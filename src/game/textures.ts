import {
  HAND_CODES,
  HAND_PALETTE,
  HAND_SRC_H,
  HAND_SRC_W,
  HAND_PAD_X,
  HAND_PAD_Y,
  JOJO_HAND_H,
  JOJO_HAND_W,
  LEFT_HAND_RLE,
  LEFT_INDEX_TIP,
  LEFT_THUMB_TIP,
  RIGHT_HAND_RLE,
  RIGHT_INDEX_TIP,
  RIGHT_THUMB_TIP,
} from './fingerHands';
import { HELLLORD_CODES, HELLLORD_PALETTE, HELLLORD_RLE } from './helllordSprite';
import {
  SUCCUBUS_CORPSE_CODES,
  SUCCUBUS_CORPSE_PALETTE,
  SUCCUBUS_CORPSE_RLE,
} from './succubusCorpseSprite';
import { EnemyKind, PickupKind, WeaponId } from './types';
import { V2_AIM_RLE, V2_CODES, V2_IDLE_RLE, V2_PALETTE } from './v2Sprite';

export { JOJO_HAND_H, JOJO_HAND_W };

export const IS_LITTLE_ENDIAN = (() => {
  const buf = new ArrayBuffer(4);
  new Uint32Array(buf)[0] = 0x0a0b0c0d;
  return new Uint8Array(buf)[0] === 0x0d;
})();
const isLittleEndian = IS_LITTLE_ENDIAN;

export function packRgba(r: number, g: number, b: number, a = 255): number {
  const rr = r & 255;
  const gg = g & 255;
  const bb = b & 255;
  const aa = a & 255;
  return isLittleEndian
    ? (aa << 24) | (bb << 16) | (gg << 8) | rr
    : (rr << 24) | (gg << 16) | (bb << 8) | aa;
}

export function shadeColor(col: number, factor: number, tintR = 0, tintG = 0, tintB = 0): number {
  if (col === 0) return 0;
  let r: number, g: number, b: number;
  if (isLittleEndian) {
    r = col & 255;
    g = (col >> 8) & 255;
    b = (col >> 16) & 255;
  } else {
    r = (col >>> 24) & 255;
    g = (col >> 16) & 255;
    b = (col >> 8) & 255;
  }
  const f = factor < 0 ? 0 : factor > 1.45 ? 1.45 : factor;
  r = Math.min(255, (r * f + tintR) | 0);
  g = Math.min(255, (g * f + tintG) | 0);
  b = Math.min(255, (b * f + tintB) | 0);
  return packRgba(r, g, b, 255);
}

function hash2(x: number, y: number, seed = 1337): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export const TEX_SIZE = 64;
export const FLOOR_SIZE = 32;
export const SPRITE_SIZE = 32;
export const BOSS_SPRITE_SIZE = 128;
export const SUCCUBUS_SPRITE_SIZE = 256;
export const HELLLORD_SPRITE_SIZE = 256;
export const V2_SPRITE_SIZE = 256;
const SRC_WEAPON_W = 144;
const SRC_WEAPON_H = 106;
export const WEAPON_W = 96;
export const WEAPON_H = 70;

export interface GameAssets {
  walls: Record<number, Uint32Array>;
  wallsExitActive: Uint32Array;
  awningFascia: Uint32Array;
  awningRoof: Uint32Array;
  awningUnder: Uint32Array;
  floors: Uint32Array[];
  hellFloor: Uint32Array;
  pentagramFloor: Uint32Array;
  enemies: Record<EnemyKind, { walk0: Uint32Array; walk1: Uint32Array; attack: Uint32Array; corpse: Uint32Array }>;
  succubusStates: {
    flapMid: Uint32Array;
    flapDown: Uint32Array;
    walk2: Uint32Array;
    flapUp: Uint32Array;
    attackFan: Uint32Array;
    attackPincer: Uint32Array;
    attackRadial: Uint32Array;
    shieldPose: Uint32Array;
  };
  helllordStates: {
    attackFireball: Uint32Array;
    attackClaw: Uint32Array;
    attackInfernal: Uint32Array;
  };
  v2States: {
    flapUp: Uint32Array;
    flapDown: Uint32Array;
    attackShotgun: Uint32Array;
    attackDash: Uint32Array;
    attackOrb: Uint32Array;
  };
  pickups: Record<PickupKind, Uint32Array>;
  banners: [Uint32Array, Uint32Array];
  projectiles: Record<'fireball' | 'plasma' | 'baron_orb' | 'rocket' | 'heart_orb' | 'nail_ray', Uint32Array>;
  weapons: Record<WeaponId, { idle: Uint32Array; fire: Uint32Array }>;
  debugAxe: { idle: Uint32Array; fire: Uint32Array };
  jojoHands: {
    leftIdle: Uint32Array;
    leftFire: Uint32Array;
    leftReload: Uint32Array;
    rightIdle: Uint32Array;
    rightFire: Uint32Array;
    rightReload: Uint32Array;
  };
  faces: Record<'normal' | 'grin' | 'pain' | 'rage' | 'dead', Uint32Array>;
}

type PixelSetter = (x: number, y: number, r: number, g: number, b: number) => void;

function createCanvasSprite(w: number, h: number, draw: (set: PixelSetter) => void): Uint32Array {
  const arr = new Uint32Array(w * h);
  const set: PixelSetter = (x, y, r, g, b) => {
    const ix = x | 0;
    const iy = y | 0;
    if (ix >= 0 && ix < w && iy >= 0 && iy < h) {
      arr[iy * w + ix] = packRgba(r, g, b, 255);
    }
  };
  draw(set);
  return arr;
}

function drawRect(set: PixelSetter, x0: number, y0: number, w: number, h: number, r: number, g: number, b: number) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      set(x, y, r, g, b);
    }
  }
}

function drawEllipse(
  set: PixelSetter,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: number,
  g: number,
  b: number
) {
  const xMin = Math.floor(cx - rx);
  const xMax = Math.ceil(cx + rx);
  const yMin = Math.floor(cy - ry);
  const yMax = Math.ceil(cy + ry);
  for (let y = yMin; y <= yMax; y++) {
    for (let x = xMin; x <= xMax; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) {
        set(x, y, r, g, b);
      }
    }
  }
}

function addOutline(arr: Uint32Array, w: number, h: number, r = 18, g = 14, b = 14) {
  const outlineCol = packRgba(r, g, b);
  const copy = new Uint32Array(arr);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (copy[y * w + x] !== 0) continue;
      const hasNeighbor =
        (x > 0 && copy[y * w + (x - 1)] !== 0) ||
        (x < w - 1 && copy[y * w + (x + 1)] !== 0) ||
        (y > 0 && copy[(y - 1) * w + x] !== 0) ||
        (y < h - 1 && copy[(y + 1) * w + x] !== 0);
      if (hasNeighbor) {
        arr[y * w + x] = outlineCol;
      }
    }
  }
}

function buildWallTextures(): { walls: Record<number, Uint32Array>; wallsExitActive: Uint32Array } {
  const walls: Record<number, Uint32Array> = {};

  // 1: Iconic Doom 1993 STARTAN2 (Warm olive-tan ribbed techbase paneling + dark vents & kickplate)
  walls[1] = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const n = (hash2(x, y, 101) - 0.5) * 14;
        const panelX = x % 32;
        // Bottom metallic kickplate + top header trim
        if (y >= 54 || y <= 5) {
          let m = 74 + n;
          if (y === 54 || y === 5) m -= 24;
          if (x % 16 === 4 && (y === 58 || y === 2)) m += 28;
          set(x, y, m + 4, m + 2, m - 2);
          continue;
        }
        // Horizontal tech ribs in the middle band
        if (y >= 28 && y <= 35) {
          const rib = y % 2 === 0 ? 44 : 78;
          set(x, y, rib + n, rib + n - 2, rib + n - 6);
          continue;
        }
        // Classic STARTAN warm tan/olive metal plates
        let r = 132 + n;
        let g = 122 + n;
        let b = 94 + n;
        if (panelX === 0 || panelX === 31 || y === 6 || y === 27 || y === 36 || y === 53) {
          r -= 46;
          g -= 44;
          b -= 36;
        } else if (panelX === 1 || y === 7 || y === 37) {
          r += 22;
          g += 20;
          b += 14;
        }
        // Vertical air-vent louvers on alternate panels
        if (panelX >= 10 && panelX <= 21 && y >= 12 && y <= 23 && panelX % 2 === 0) {
          r -= 38;
          g -= 36;
          b -= 30;
        }
        set(x, y, Math.max(18, r), Math.max(18, g), Math.max(16, b));
      }
    }
  });

  // 2: Doom BROWN/DOORTRAK Hazard Steel Bulkhead
  walls[2] = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const n = (hash2(x, y, 202) - 0.5) * 15;
        if (y >= 24 && y <= 39) {
          const stripe = ((x + y) >> 3) & 1;
          if (stripe) {
            set(x, y, 212 + n, 152 + n, 26);
          } else {
            set(x, y, 32 + n * 0.5, 28 + n * 0.5, 24);
          }
        } else {
          let v = 76 + n;
          if (x % 32 === 0 || x % 32 === 31 || y === 0 || y === 23 || y === 40 || y === 63) v -= 28;
          if (x % 32 === 1 || y === 1 || y === 41) v += 16;
          set(x, y, v + 12, v + 4, v - 6);
        }
      }
    }
  });

  // 3: Snowy Alpine Granite Cliff (Chiseled slate rock + thick snowdrift cap)
  walls[3] = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let x = 0; x < 64; x++) {
      const snowDepth = 9 + Math.round(Math.sin(x * 0.28) * 2.5 + hash2(x, 0, 305) * 3);
      for (let y = 0; y < 64; y++) {
        const n = (hash2(x, y, 303) - 0.5) * 20;
        if (y < snowDepth) {
          // Crisp Alpine snowdrift cap
          const frost = hash2(x, y, 311) * 16;
          set(x, y, Math.min(248, 212 + frost + n * 0.4), Math.min(252, 224 + frost + n * 0.4), Math.min(255, 240 + frost * 0.6));
        } else if (y === snowDepth || y === snowDepth + 1) {
          // Icy shadow lip under snow overhang
          set(x, y, 128 + n * 0.5, 152 + n * 0.5, 182 + n * 0.5);
        } else {
          // Chiseled Alpine slate-granite crags
          const row = ((y - 8) / 14) | 0;
          const off = (row & 1) * 14;
          const bx = (x + off) % 28;
          const by = (y - 8) % 14;
          const seam = bx === 0 || by === 0;
          const bevel = bx === 1 || by === 1 ? 18 : bx === 27 || by === 13 ? -16 : 0;
          const patch = hash2((x + off) >> 4, row, 89) * 18;
          const base = seam ? 42 : 70 + patch + bevel + n;
          // Occasional frosted snow dust specks on rock ledges
          if (!seam && by === 2 && hash2(x, y, 333) > 0.62) {
            set(x, y, 188, 202, 220);
          } else {
            set(x, y, Math.max(24, base - 2), Math.max(28, base + 4), Math.max(34, base + 14));
          }
        }
      }
    }
  });

  // 4: Classic Doom TEKWALL4 Computer / Slime Conduit
  walls[4] = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const n = (hash2(x, y, 404) - 0.5) * 12;
        // Dark ribbed computer casing
        let base = 52 + n + (x % 4 === 0 ? -10 : 4);
        if (x < 4 || x > 59 || y < 4 || y > 59) base -= 14;
        set(x, y, base, base + 4, base + 6);
      }
    }
    // Glowing green CRT / UAC slime monitor banks
    drawRect(set, 10, 12, 18, 16, 18, 28, 22);
    drawRect(set, 12, 14, 14, 12, 34, 145, 58);
    drawRect(set, 14, 17, 10, 2, 125, 255, 130);
    drawRect(set, 14, 21, 7, 2, 85, 220, 95);

    drawRect(set, 36, 12, 18, 16, 18, 28, 22);
    drawRect(set, 38, 14, 14, 12, 34, 145, 58);
    drawRect(set, 40, 16, 10, 3, 140, 255, 145);
    drawRect(set, 40, 22, 9, 2, 235, 180, 40);

    // Lower conduit piping
    drawRect(set, 8, 38, 48, 16, 26, 34, 28);
    for (let x = 10; x < 54; x += 6) {
      drawRect(set, x, 40, 4, 12, 42, 175, 65);
      drawRect(set, x + 1, 41, 2, 10, 110, 245, 120);
    }
  });

  // 5: Doom GSTONE / MARBLE Demon Pillar with glowing sigil
  walls[5] = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const n = (hash2(x, y, 505) - 0.5) * 18;
        const border = x < 5 || x > 58 || y < 5 || y > 58 ? -16 : 0;
        const v = Math.max(20, 62 + n + border);
        set(x, y, v + 8, v + 12, v);
      }
    }
    // Carved fiery demon cross/sigil
    drawRect(set, 29, 14, 6, 36, 225, 75, 22);
    drawRect(set, 20, 24, 24, 5, 225, 75, 22);
    drawRect(set, 31, 16, 2, 32, 255, 195, 75);
    drawRect(set, 22, 26, 20, 2, 255, 195, 75);
  });

  // 6: Dark Basalt Fortress Wall Draped with Red Demonic Army Banner
  walls[6] = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const n = (hash2(x, y, 606) - 0.5) * 16;
        const row = (y / 16) | 0;
        const seam = x % 32 === 0 || y % 16 === 0 ? -18 : 0;
        const v = Math.max(18, 54 + n + seam + (row & 1 ? 4 : 0));
        set(x, y, v + 6, v, v + 2);
      }
    }
    // Iron crossbar mount
    drawRect(set, 12, 7, 40, 3, 98, 104, 114);
    drawRect(set, 10, 6, 4, 5, 212, 168, 56);
    drawRect(set, 50, 6, 4, 5, 212, 168, 56);
    // Crimson demonic army cloth with dark shadow folds & tapered point
    for (let y = 10; y <= 55; y++) {
      const halfW = y < 44 ? 16 : Math.max(1, Math.round(((55 - y) / 11) * 16));
      for (let x = 32 - halfW; x <= 32 + halfW; x++) {
        const fold = Math.sin((x - 32) * 0.48) * 26;
        const edgeGold = Math.abs(x - 32) >= halfW - 1 || y === 10 || y > 52;
        if (edgeGold) {
          set(x, y, 214, 162, 48);
        } else {
          set(x, y, Math.max(92, Math.min(240, 178 + fold)), Math.max(12, 18 + fold * 0.2), Math.max(14, 22 + fold * 0.2));
        }
      }
    }
    // Unholy horned demonic skull sigil on the red banner
    drawRect(set, 26, 20, 12, 11, 20, 14, 16);
    drawRect(set, 23, 16, 3, 6, 22, 16, 18);
    drawRect(set, 38, 16, 3, 6, 22, 16, 18);
    drawRect(set, 28, 23, 3, 3, 255, 210, 82);
    drawRect(set, 33, 23, 3, 3, 255, 210, 82);
    drawRect(set, 29, 31, 6, 8, 20, 14, 16);
    drawRect(set, 25, 34, 14, 2, 225, 175, 58);
  });

  // 7: Hell Volcanic Obsidian Rock with glowing molten magma fissures
  walls[7] = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const n = (hash2(x, y, 707) - 0.5) * 16;
        const veinA = Math.abs(Math.sin(x * 0.21 + Math.cos(y * 0.17) * 2.1));
        const veinB = Math.abs(Math.cos(y * 0.24 - Math.sin(x * 0.16) * 1.9));
        const crack = Math.min(veinA, veinB);
        if (crack < 0.095 && y > 8 && y < 58) {
          set(x, y, 255, crack < 0.04 ? 210 : 110, crack < 0.04 ? 64 : 18);
        } else if (crack < 0.16 && y > 6 && y < 60) {
          set(x, y, 138 + n * 0.5, 24, 12);
        } else {
          const rock = Math.max(16, 42 + n + (((x ^ y) & 3) === 0 ? -6 : 4));
          set(x, y, rock + 14, rock, rock - 4);
        }
      }
    }
    // Scorched molten base glow along bottom ledge
    for (let y = 57; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const heat = (y - 56) / 7;
        const pulse = hash2(x >> 1, y, 719);
        set(x, y, Math.min(255, (140 + heat * 115 + pulse * 24) | 0), (24 + heat * 115 * pulse) | 0, 12);
      }
    }
  });

  // 8: Scorched Hell Obsidian Brick with Burning Demonic Banner & Magma Runes
  walls[8] = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const n = (hash2(x, y, 808) - 0.5) * 14;
        const row = (y / 12) | 0;
        const seam = (x + (row & 1 ? 16 : 0)) % 32 === 0 || y % 12 === 0;
        if (seam && y > 10 && y < 58) {
          set(x, y, 195, 58, 16);
        } else {
          const v = Math.max(14, 38 + n);
          set(x, y, v + 16, v + 2, v);
        }
      }
    }
    // Charred iron mount + fiery crimson-orange Hell banner
    drawRect(set, 12, 7, 40, 3, 62, 40, 38);
    for (let y = 10; y <= 55; y++) {
      const halfW = y < 44 ? 16 : Math.max(1, Math.round(((55 - y) / 11) * 16));
      for (let x = 32 - halfW; x <= 32 + halfW; x++) {
        const fold = Math.sin((x - 32) * 0.48) * 24;
        const edgeEmber = Math.abs(x - 32) >= halfW - 1 || y === 10 || y > 52;
        if (edgeEmber) {
          set(x, y, 255, 148, 36);
        } else {
          set(x, y, Math.max(115, Math.min(250, 198 + fold)), Math.max(14, 24 + fold * 0.25), 14);
        }
      }
    }
    // Horned Helllord sigil in molten orange/gold
    drawRect(set, 26, 20, 12, 11, 20, 8, 6);
    drawRect(set, 23, 15, 3, 7, 24, 10, 8);
    drawRect(set, 38, 15, 3, 7, 24, 10, 8);
    drawRect(set, 28, 23, 3, 3, 255, 112, 32);
    drawRect(set, 33, 23, 3, 3, 255, 112, 32);
    drawRect(set, 28, 29, 8, 3, 255, 196, 86);
  });

  // 9: Doom Exit Door/Switch (Locked = Crimson, Open = Bright Emerald)
  const makeExit = (unlocked: boolean) =>
    createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const n = (hash2(x, y, 909) - 0.5) * 12;
          const v = 78 + n - (x % 8 === 0 ? 14 : 0);
          set(x, y, v, v + 3, v + 6);
        }
      }
      drawRect(set, 14, 12, 36, 40, 28, 30, 34);
      drawRect(set, 16, 14, 32, 36, 54, 58, 66);
      if (unlocked) {
        drawRect(set, 22, 20, 20, 18, 28, 215, 82);
        drawRect(set, 25, 23, 14, 12, 130, 255, 165);
        drawRect(set, 20, 42, 24, 4, 80, 255, 120);
      } else {
        drawRect(set, 22, 20, 20, 18, 195, 32, 28);
        drawRect(set, 25, 23, 14, 12, 255, 95, 70);
        drawRect(set, 20, 42, 24, 4, 235, 180, 50);
      }
    });

  walls[9] = makeExit(false);
  const wallsExitActive = makeExit(true);

  return { walls, wallsExitActive };
}

function buildFloorTextures(): Uint32Array[] {
  // 0: Doom FLAT14 / CEIL5 steel plating
  const f0 = createCanvasSprite(FLOOR_SIZE, FLOOR_SIZE, (set) => {
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = (hash2(x, y, 11) - 0.5) * 12;
        const seam = x === 0 || y === 0 || x === 16 || y === 16 ? -16 : 0;
        const v = 54 + n + seam;
        set(x, y, v + 2, v, v + 4);
      }
    }
  });
  // 1: Doom NUKAGE-bordered floor plates
  const f1 = createCanvasSprite(FLOOR_SIZE, FLOOR_SIZE, (set) => {
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = (hash2(x, y, 12) - 0.5) * 12;
        const seam = x % 16 === 0 || y % 16 === 0 ? -14 : 0;
        set(x, y, 44 + n + seam, 56 + n + seam, 42 + n + seam);
      }
    }
  });
  // 2: Crisp Alpine Packed Snow & Granite Trail
  const f2 = createCanvasSprite(FLOOR_SIZE, FLOOR_SIZE, (set) => {
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = (hash2(x, y, 13) - 0.5) * 20;
        const patch = hash2(x >> 2, y >> 2, 19);
        if (patch < 0.24) {
          // Exposed cold Alpine slate pebble patch
          set(x, y, 108 + n, 120 + n, 138 + n);
        } else {
          // Crisp snowfield with cool ice-blue shading
          const drift = ((x + y) & 7) === 0 ? -12 : 6;
          set(x, y, Math.min(232, 174 + n + drift), Math.min(238, 188 + n + drift), Math.min(248, 208 + n + drift));
        }
      }
    }
  });
  return [f0, f1, f2];
}

function buildPentagramFloorTexture(): Uint32Array {
  return createCanvasSprite(FLOOR_SIZE, FLOOR_SIZE, (set) => {
    const cx = 15.5;
    const cy = 15.5;
    const drawLine = (x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number) => {
      const steps = 36;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = Math.round(x0 + (x1 - x0) * t);
        const py = Math.round(y0 + (y1 - y0) * t);
        set(px, py, r, g, b);
      }
    };

    for (let y = 0; y < FLOOR_SIZE; y++) {
      for (let x = 0; x < FLOOR_SIZE; x++) {
        const d = Math.hypot(x - cx, y - cy);
        const n = (hash2(x, y, 666) - 0.5) * 14;
        if (d > 14.5) {
          // Outer dark obsidian stone tile edge
          const v = 50 + n;
          set(x, y, v + 4, v, v + 2);
        } else if (d >= 12.6) {
          // Glowing crimson outer summoning ring
          set(x, y, 245, 58, 72);
        } else if (d >= 11.4) {
          set(x, y, 165, 22, 34);
        } else {
          // Scorched basalt interior with warm demonic ember glow
          const glow = Math.max(0, 1 - d / 12) * 44;
          set(x, y, Math.min(255, 36 + glow + n), 18 + n * 0.4, 22 + n * 0.4);
        }
      }
    }

    // Inverted 5-pointed star inside the summoning ring
    const verts: Array<[number, number]> = [];
    for (let k = 0; k < 5; k++) {
      const a = Math.PI / 2 + (k * Math.PI * 2) / 5;
      verts.push([cx + Math.cos(a) * 12.2, cy + Math.sin(a) * 12.2]);
    }
    for (let k = 0; k < 5; k++) {
      const a = verts[k];
      const b = verts[(k + 2) % 5];
      drawLine(a[0], a[1], b[0], b[1], 255, 110, 118);
    }
    drawEllipse(set, cx, cy, 2.2, 2.2, 255, 220, 175);
  });
}

function buildHellFloorTexture(): Uint32Array {
  return createCanvasSprite(FLOOR_SIZE, FLOOR_SIZE, (set) => {
    for (let y = 0; y < FLOOR_SIZE; y++) {
      for (let x = 0; x < FLOOR_SIZE; x++) {
        const n = (hash2(x, y, 667) - 0.5) * 14;
        const f1 = Math.abs(Math.sin(x * 0.34 + Math.cos(y * 0.28) * 1.9));
        const f2 = Math.abs(Math.cos(y * 0.31 - Math.sin(x * 0.25) * 1.8));
        const fissure = Math.min(f1, f2);
        if (fissure < 0.085) {
          // Glowing magma core
          set(x, y, 255, fissure < 0.04 ? 206 : 114, fissure < 0.04 ? 62 : 22);
        } else if (fissure < 0.165) {
          // Dark crimson heat crust
          set(x, y, 144 + n * 0.4, 28, 14);
        } else {
          // Scorched obsidian volcanic basalt
          const base = Math.max(16, 36 + n + (((x ^ y) & 3) === 0 ? -5 : 4));
          set(x, y, base + 12, base, base - 2);
        }
      }
    }
  });
}

function buildAwningTextures(): {
  awningFascia: Uint32Array;
  awningRoof: Uint32Array;
  awningUnder: Uint32Array;
} {
  // 64x64 Exterior Awning / Toldo Valance: ribbed crimson & cream canopy stripes + iron top rail + scalloped overhang edge
  const awningFascia = createCanvasSprite(TEX_SIZE, TEX_SIZE, (set) => {
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const n = (hash2(x, y, 712) - 0.5) * 14;
        const seam = x % 16 === 0;
        const stripe = ((x >> 3) & 1) === 0;
        // Top riveted steel mounting beam
        if (y <= 7) {
          let m = 78 + n - (y === 0 || y === 7 ? 24 : 0);
          if (x % 16 === 4 && y >= 3 && y <= 4) m += 38;
          set(x, y, m + 4, m + 2, m + 6);
          continue;
        }
        // Bottom scalloped awning valance lip
        const scallop = 52 + ((Math.sin((x / 16) * Math.PI) * 7) | 0);
        if (y > scallop) {
          // Dark iron shadow support truss under scalloped edge
          const v = 34 + n * 0.5;
          set(x, y, v + 6, v, v + 2);
          continue;
        }
        if (y >= scallop - 2) {
          // Gold/amber braided awning trim border
          set(x, y, 212 + n, 158 + n, 48);
          continue;
        }
        // Diagonal sloped-shadow ribs across crimson & warm bone-steel awning stripes
        const shade = 0.78 + (1 - y / 56) * 0.24 - (seam ? 0.22 : 0);
        if (stripe) {
          set(x, y, Math.min(235, 178 * shade + n), 34 * shade, 38 * shade);
        } else {
          set(x, y, Math.min(240, 206 * shade + n), Math.min(232, 190 * shade + n), Math.min(220, 168 * shade + n));
        }
      }
    }
  });

  // 32x32 Corrugated Awning Canopy Roof Top (viewed from above / higher terraces)
  const awningRoof = createCanvasSprite(FLOOR_SIZE, FLOOR_SIZE, (set) => {
    for (let y = 0; y < FLOOR_SIZE; y++) {
      for (let x = 0; x < FLOOR_SIZE; x++) {
        const n = (hash2(x, y, 733) - 0.5) * 12;
        const stripe = ((x >> 2) & 1) === 0;
        const rib = x % 4 === 0 ? -18 : x % 4 === 1 ? 14 : 0;
        const crossSeam = y === 0 || y === 15 || y === 16 || y === 31;
        if (crossSeam) {
          const m = 62 + n;
          set(x, y, m + 8, m + 4, m);
        } else if (stripe) {
          set(x, y, Math.max(40, 156 + rib + n), Math.max(12, 30 + rib * 0.3), Math.max(14, 34 + rib * 0.3));
        } else {
          set(x, y, Math.max(45, 168 + rib + n), Math.max(45, 156 + rib + n), Math.max(45, 142 + rib + n));
        }
      }
    }
  });

  // 32x32 Finished Awning Underside / Ribbed Steel & Crimson Canopy Soffit with warm recessed light strips
  const awningUnder = createCanvasSprite(FLOOR_SIZE, FLOOR_SIZE, (set) => {
    for (let y = 0; y < FLOOR_SIZE; y++) {
      for (let x = 0; x < FLOOR_SIZE; x++) {
        const n = (hash2(x, y, 755) - 0.5) * 10;
        const beamX = x === 0 || x === 15 || x === 16 || x === 31;
        const beamY = y === 0 || y === 15 || y === 16 || y === 31;
        const stripe = ((x >> 2) & 1) === 0;
        const rib = x % 4 === 0 ? -12 : x % 4 === 1 ? 10 : 0;
        if (x >= 12 && x <= 19 && y >= 5 && y <= 10) {
          // Bright recessed warm amber ceiling light panel
          const core = x >= 14 && x <= 17 && y >= 6 && y <= 9;
          set(x, y, core ? 255 : 242, core ? 236 : 186, core ? 172 : 84);
        } else if (beamX || beamY) {
          const b = 74 + n;
          set(x, y, b + 6, b + 8, b + 14);
        } else if (stripe) {
          // Visible underside of crimson canopy ribs
          set(x, y, Math.max(92, 138 + rib + n), Math.max(30, 48 + rib * 0.4), Math.max(32, 52 + rib * 0.4));
        } else {
          // Light steel/cream soffit paneling
          const base = 136 + rib + n;
          set(x, y, Math.min(210, base + 6), Math.min(206, base + 2), Math.min(200, base - 4));
        }
      }
    }
  });

  return { awningFascia, awningRoof, awningUnder };
}

function buildEnemySprites(): GameAssets['enemies'] {
  // Authentic 32x32 Doom 1993 Zombieman / Former Human
  const makeTrooper = (pose: 'walk0' | 'walk1' | 'attack' | 'corpse') => {
    const arr = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
      if (pose === 'corpse') {
        drawEllipse(set, 16, 27, 11, 3, 135, 22, 24);
        drawRect(set, 7, 23, 17, 5, 86, 98, 66);
        drawRect(set, 18, 22, 5, 5, 165, 116, 92);
        return;
      }
      const step = pose === 'walk0' ? -1 : pose === 'walk1' ? 1 : 0;
      // Combat boots & olive pants
      drawRect(set, 10, 21 + (step > 0 ? 1 : 0), 5, 9, 64, 72, 48);
      drawRect(set, 17, 21 + (step < 0 ? 1 : 0), 5, 9, 64, 72, 48);
      drawRect(set, 9, 28 + (step > 0 ? 1 : 0), 6, 3, 36, 32, 28);
      drawRect(set, 17, 28 + (step < 0 ? 1 : 0), 6, 3, 36, 32, 28);
      // Olive UAC chest armor + belt
      drawRect(set, 9, 12, 14, 10, 88, 102, 68);
      drawRect(set, 11, 13, 10, 7, 112, 128, 84);
      drawRect(set, 9, 20, 14, 2, 48, 42, 34);
      // Helmet + zombie skin + glowing crimson eyes
      drawEllipse(set, 16, 7, 5, 4.5, 76, 88, 60);
      drawRect(set, 13, 6, 6, 5, 186, 136, 108);
      drawRect(set, 12, 3, 8, 3, 94, 108, 74);
      set(14, 8, 255, 38, 38);
      set(17, 8, 255, 38, 38);
      // Arms & Assault Rifle
      drawRect(set, 6, 13, 3, 7, 174, 126, 98);
      drawRect(set, 22, 13, 4, 6, 174, 126, 98);
      if (pose === 'attack') {
        drawRect(set, 17, 14, 10, 4, 42, 46, 52);
        drawEllipse(set, 27, 15, 3.5, 3.5, 255, 165, 30);
        drawEllipse(set, 27, 15, 2, 2, 255, 245, 160);
      } else {
        drawRect(set, 8, 15, 15, 3, 44, 48, 54);
        drawRect(set, 12, 16, 6, 2, 74, 80, 88);
      }
    });
    addOutline(arr, SPRITE_SIZE, SPRITE_SIZE);
    return arr;
  };

  // Authentic 32x32 Doom 1993 Imp (Spiny brown demon with chest spikes & glowing fireball)
  const makeImp = (pose: 'walk0' | 'walk1' | 'attack' | 'corpse') => {
    const arr = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
      if (pose === 'corpse') {
        drawEllipse(set, 16, 27, 11, 3, 145, 24, 24);
        drawRect(set, 6, 23, 19, 5, 124, 68, 40);
        return;
      }
      const sway = pose === 'walk0' ? -1 : pose === 'walk1' ? 1 : 0;
      // Muscular clawed legs
      drawRect(set, 10 + sway, 20, 4, 10, 116, 62, 38);
      drawRect(set, 18 - sway, 20, 4, 10, 116, 62, 38);
      // Brown demonic torso + lighter abs
      drawEllipse(set, 16, 15, 7, 6.5, 136, 72, 42);
      drawEllipse(set, 16, 15, 4.5, 4.5, 162, 92, 56);
      // Iconic white bone spikes on shoulders & chest
      drawRect(set, 8, 10, 2, 3, 224, 212, 186);
      drawRect(set, 22, 10, 2, 3, 224, 212, 186);
      set(15, 13, 224, 212, 186);
      set(16, 16, 224, 212, 186);
      // Horned skull & fiery yellow eyes
      drawEllipse(set, 16, 7, 4.5, 4.5, 142, 76, 44);
      set(14, 6, 255, 220, 35);
      set(18, 6, 255, 220, 35);
      drawRect(set, 14, 9, 4, 1, 225, 195, 160);
      // Clawed arms
      if (pose === 'attack') {
        drawRect(set, 5, 8, 4, 7, 136, 72, 42);
        drawRect(set, 22, 7, 4, 7, 136, 72, 42);
        drawEllipse(set, 25, 6, 4, 4, 255, 120, 20);
        drawEllipse(set, 25, 6, 2, 2, 255, 240, 140);
      } else {
        drawRect(set, 6, 12, 3, 9, 124, 66, 38);
        drawRect(set, 23, 12, 3, 9, 124, 66, 38);
      }
    });
    addOutline(arr, SPRITE_SIZE, SPRITE_SIZE);
    return arr;
  };

  // Authentic 32x32 Doom 1993 Pinky Demon (Hulking magenta bull-demon with huge jaws)
  const makePinky = (pose: 'walk0' | 'walk1' | 'attack' | 'corpse') => {
    const arr = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
      if (pose === 'corpse') {
        drawEllipse(set, 16, 27, 12, 3.5, 165, 26, 34);
        drawEllipse(set, 16, 25, 10, 4, 192, 82, 102);
        return;
      }
      const hop = pose === 'walk0' ? 0 : pose === 'walk1' ? -1 : -2;
      // Heavy digitigrade legs
      drawRect(set, 8, 21, 5, 10, 168, 68, 86);
      drawRect(set, 19, 21, 5, 10, 168, 68, 86);
      // Hulking muscular pink shoulders & chest
      drawEllipse(set, 16, 15 + hop, 10, 8, 204, 86, 108);
      drawEllipse(set, 16, 15 + hop, 7, 5, 232, 114, 136);
      // Horns
      drawRect(set, 7, 5 + hop, 3, 5, 235, 220, 195);
      drawRect(set, 22, 5 + hop, 3, 5, 235, 220, 195);
      // Gaping fanged jaw
      drawRect(set, 11, 13 + hop, 10, 6, pose === 'attack' ? 185 : 95, 20, 32);
      drawRect(set, 12, 13 + hop, 2, 2, 245, 240, 225);
      drawRect(set, 18, 13 + hop, 2, 2, 245, 240, 225);
      set(12, 9 + hop, 255, 230, 45);
      set(19, 9 + hop, 255, 230, 45);
    });
    addOutline(arr, SPRITE_SIZE, SPRITE_SIZE);
    return arr;
  };

  // Authentic 32x32 Doom 1993 Baron of Hell (Towering crimson horned torso + goat legs + green plasma hands)
  const makeBaron = (pose: 'walk0' | 'walk1' | 'attack' | 'corpse') => {
    const arr = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
      if (pose === 'corpse') {
        drawEllipse(set, 16, 27, 13, 3.5, 90, 225, 105);
        drawEllipse(set, 16, 25, 11, 4, 164, 42, 46);
        return;
      }
      // Furred brown goat legs & hooves
      drawRect(set, 9, 20, 4, 11, 106, 72, 54);
      drawRect(set, 19, 20, 4, 11, 106, 72, 54);
      drawRect(set, 9, 29, 4, 2, 32, 28, 28);
      drawRect(set, 19, 29, 4, 2, 32, 28, 28);
      // Massive crimson chest
      drawEllipse(set, 16, 14, 9, 7.5, 186, 44, 48);
      drawEllipse(set, 16, 14, 6, 5, 218, 66, 70);
      // Horned demonic head
      drawEllipse(set, 16, 6, 4.5, 4, 186, 44, 48);
      drawRect(set, 8, 1, 4, 4, 228, 212, 175);
      drawRect(set, 20, 1, 4, 4, 228, 212, 175);
      set(14, 6, 130, 255, 110);
      set(18, 6, 130, 255, 110);
      if (pose === 'attack') {
        drawRect(set, 3, 7, 5, 7, 186, 44, 48);
        drawRect(set, 24, 7, 5, 7, 186, 44, 48);
        drawEllipse(set, 5, 7, 3.5, 3.5, 75, 255, 115);
        drawEllipse(set, 27, 7, 3.5, 3.5, 75, 255, 115);
      } else {
        drawRect(set, 4, 11, 4, 9, 172, 40, 44);
        drawRect(set, 24, 11, 4, 9, 172, 40, 44);
      }
    });
    addOutline(arr, SPRITE_SIZE, SPRITE_SIZE);
    return arr;
  };

  // Doom 3 Cyberdemon (128x128 High-Res Heavy Biomechanical Boss: corrugated ivory horns, cyber-skull, glowing chest furnace, rotary rocket cannon, chrome hydraulic leg)
  const makeCyberdemon = (pose: 'walk0' | 'walk1' | 'attack' | 'corpse') => {
    const S = BOSS_SPRITE_SIZE; // 128
    const arr = createCanvasSprite(S, S, (set) => {
      const clampC = (v: number) => Math.max(0, Math.min(255, v | 0));
      const drawCylRect = (
        x0: number,
        y0: number,
        w: number,
        h: number,
        r: number,
        g: number,
        b: number,
        seed = 19
      ) => {
        for (let py = y0 | 0; py < ((y0 + h) | 0); py++) {
          for (let px = x0 | 0; px < ((x0 + w) | 0); px++) {
            const nx = ((px - x0) / Math.max(1, w)) * 2 - 1;
            const shade = 1.18 - nx * nx * 0.48 + (hash2(px, py, seed) - 0.5) * 0.1;
            set(px, py, clampC(r * shade), clampC(g * shade), clampC(b * shade));
          }
        }
      };
      const drawMuscleEllipse = (
        cx: number,
        cy: number,
        rx: number,
        ry: number,
        r: number,
        g: number,
        b: number,
        seed = 31
      ) => {
        const minX = Math.floor(cx - rx - 1);
        const maxX = Math.ceil(cx + rx + 1);
        const minY = Math.floor(cy - ry - 1);
        const maxY = Math.ceil(cy + ry + 1);
        for (let py = minY; py <= maxY; py++) {
          for (let px = minX; px <= maxX; px++) {
            const dx = (px - cx) / rx;
            const dy = (py - cy) / ry;
            const d2 = dx * dx + dy * dy;
            if (d2 <= 1.0) {
              const rim = 1.15 - d2 * 0.42 - dy * 0.16;
              const stria = Math.sin(py * 0.55 + dx * 2.2) * 0.06 + (hash2(px, py, seed) - 0.5) * 0.08;
              const f = rim + stria;
              set(px, py, clampC(r * f), clampC(g * f), clampC(b * f));
            }
          }
        }
      };
      const drawTaperedCurve = (
        x0: number,
        y0: number,
        cx: number,
        cy: number,
        x1: number,
        y1: number,
        r0: number,
        r1: number,
        paint: (t: number, distFrac: number, px: number, py: number) => [number, number, number]
      ) => {
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const mt = 1 - t;
          const bx = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
          const by = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
          const rad = r0 + (r1 - r0) * t;
          const ir = Math.ceil(rad);
          for (let oy = -ir; oy <= ir; oy++) {
            for (let ox = -ir; ox <= ir; ox++) {
              const d = Math.hypot(ox, oy);
              if (d <= rad) {
                const col = paint(t, d / Math.max(0.5, rad), (bx + ox) | 0, (by + oy) | 0);
                set(bx + ox, by + oy, col[0], col[1], col[2]);
              }
            }
          }
        }
      };

      if (pose === 'corpse') {
        drawMuscleEllipse(64, 110, 52, 13, 128, 18, 22, 44);
        drawMuscleEllipse(64, 102, 44, 15, 118, 42, 40, 45);
        drawCylRect(16, 94, 34, 16, 86, 94, 108, 12); // Shattered rocket cannon
        drawCylRect(74, 96, 30, 14, 124, 134, 148, 13); // Wrecked steel prosthetic leg
        drawMuscleEllipse(52, 86, 15, 11, 148, 56, 52, 14);
        drawTaperedCurve(40, 82, 26, 72, 20, 62, 5, 1.5, (t) => [
          clampC(215 + t * 30),
          clampC(196 + t * 28),
          clampC(156 + t * 26),
        ]);
        drawMuscleEllipse(62, 96, 8, 6, 235, 95, 22, 15);
        return;
      }

      const stepL = pose === 'walk0' ? -3 : pose === 'walk1' ? 3 : 0;
      const stepR = -stepL;
      const bob = pose === 'attack' ? -2 : pose === 'walk1' ? 2 : 0;
      const enragedGlow = pose === 'attack' ? 1.25 : 1.0;

      // 1. RIGHT-SIDE FLESH DEMON LEG (muscular crimson thigh, calf, scarred tendons, obsidian cloven hoof)
      drawMuscleEllipse(82, 86 + stepL, 12, 17, 132, 46, 44, 21);
      drawCylRect(74, 96 + stepL, 16, 20, 118, 42, 40, 22);
      drawCylRect(77, 98 + stepL, 6, 16, 154, 62, 56, 23); // Highlight muscle bundle
      drawCylRect(72, 114 + stepL, 20, 10, 38, 30, 32, 24); // Cloven dark hoof
      drawRect(set, 80, 118 + stepL, 3, 6, 18, 14, 16); // Hoof split

      // 2. LEFT-SIDE CYBERNETIC PROSTHETIC TITANIUM LEG (exposed actuators, chrome hydraulic piston, glowing orange knee core, mech-hoof)
      drawCylRect(35, 74 + stepR, 18, 18, 72, 80, 92, 31); // Upper thigh armor shroud
      drawCylRect(37, 76 + stepR, 14, 4, 128, 138, 154, 32);
      // Exposed steel frame & vertical chrome piston rod
      drawCylRect(36, 90 + stepR, 16, 24, 54, 60, 70, 33);
      drawCylRect(38, 91 + stepR, 4, 22, 184, 194, 212, 34); // Chrome hydraulic rod
      drawCylRect(46, 92 + stepR, 3, 20, 36, 40, 48, 35); // Dark shadow cable
      // Heavy Knee Actuator Joint + Glowing Orange Servo
      drawCylRect(32, 88 + stepR, 23, 8, 104, 114, 130, 36);
      drawRect(set, 38, 90 + stepR, 7, 4, 255, 132, 28);
      drawRect(set, 40, 91 + stepR, 3, 2, 255, 236, 150);
      // Heavy Titanium Mech-Foot & Heel Spur
      drawCylRect(29, 113 + stepR, 26, 11, 64, 72, 84, 37);
      drawCylRect(31, 114 + stepR, 22, 3, 136, 146, 162, 38);
      drawRect(set, 32, 121 + stepR, 6, 3, 30, 34, 42);
      drawRect(set, 45, 121 + stepR, 7, 3, 30, 34, 42);

      // 3. PELVIC ARMOR PLATING & HYDRAULIC WAIST CABLES
      drawCylRect(38, 66 + bob, 52, 16, 56, 62, 72, 40);
      drawCylRect(42, 68 + bob, 44, 7, 118, 44, 42, 41);
      drawCylRect(52, 66 + bob, 24, 14, 96, 104, 118, 42);
      // Waist hydraulic pipes
      drawCylRect(41, 62 + bob, 5, 14, 142, 150, 166, 43);
      drawCylRect(82, 62 + bob, 5, 14, 142, 150, 166, 44);
      drawRect(set, 56, 70 + bob, 16, 4, 38, 42, 50);

      // 4. COLOSSAL BIOMECHANICAL TORSO (striated crimson musculature + bolted shoulder pauldrons + exposed rib struts + molten chest reactor)
      drawMuscleEllipse(64, 48 + bob, 33, 23, 128, 46, 44, 51);
      drawMuscleEllipse(52, 44 + bob, 14, 11, 162, 60, 56, 52); // Right pec
      drawMuscleEllipse(76, 44 + bob, 14, 11, 162, 60, 56, 53); // Left pec
      // Dark battle scars across crimson abs/chest
      drawCylRect(54, 55 + bob, 20, 11, 106, 38, 38, 54);
      // Heavy Gunmetal Shoulder Pauldrons & Harness Struts
      drawCylRect(28, 30 + bob, 18, 22, 68, 76, 88, 55);
      drawCylRect(82, 30 + bob, 18, 22, 68, 76, 88, 56);
      drawCylRect(30, 31 + bob, 14, 4, 138, 148, 166, 57);
      drawCylRect(84, 31 + bob, 14, 4, 138, 148, 166, 58);
      // Rivets on shoulder armor
      set(33, 36 + bob, 220, 228, 240);
      set(41, 36 + bob, 220, 228, 240);
      set(87, 36 + bob, 220, 228, 240);
      set(95, 36 + bob, 220, 228, 240);
      // Exposed steel ribcage framing the molten chest furnace
      drawCylRect(45, 42 + bob, 38, 4, 88, 96, 110, 59);
      drawCylRect(48, 51 + bob, 32, 4, 88, 96, 110, 60);
      // Incandescent Doom 3 Molten Hell-Core Furnace
      drawMuscleEllipse(64, 47 + bob, 10, 8.5, 44, 24, 24, 61);
      drawMuscleEllipse(64, 47 + bob, 8.5 * enragedGlow, 7.2 * enragedGlow, 255, 118, 20, 62);
      drawMuscleEllipse(64, 47 + bob, 4.8 * enragedGlow, 4.0 * enragedGlow, 255, 228, 110, 63);
      drawMuscleEllipse(64, 47 + bob, 2.2, 2.0, 255, 255, 230, 64);
      // Glowing orange plasma veins from chest core into cannon & legs
      drawTaperedCurve(56, 48 + bob, 40, 42 + bob, 26, 46 + bob, 2.2, 1.4, () => [255, 128, 28]);

      // 5. TOWERING CYBER-DEMON SKULL HEAD + MASSIVE CURVED CORRUGATED IVORY HORNS
      drawMuscleEllipse(64, 23 + bob, 14, 13, 134, 50, 46, 70);
      drawMuscleEllipse(64, 25 + bob, 10.5, 9.5, 168, 66, 60, 71);
      // Sweeping corrugated ivory ram horns curving wide and high!
      drawTaperedCurve(52, 17 + bob, 34, 4 + bob, 26, 19 + bob, 6.2, 1.5, (t, d) => {
        const ring = Math.sin(t * 28) * 14;
        const sh = 1.0 - d * 0.25;
        return [clampC((222 + ring) * sh), clampC((206 + ring) * sh), clampC((172 + ring) * sh)];
      });
      drawTaperedCurve(76, 17 + bob, 94, 4 + bob, 102, 19 + bob, 6.2, 1.5, (t, d) => {
        const ring = Math.sin(t * 28) * 14;
        const sh = 1.0 - d * 0.25;
        return [clampC((222 + ring) * sh), clampC((206 + ring) * sh), clampC((172 + ring) * sh)];
      });
      // Cybernetic titanium brow plate & cranial ridge
      drawCylRect(53, 14 + bob, 22, 6, 86, 94, 108, 72);
      drawCylRect(57, 13 + bob, 14, 2, 154, 164, 182, 73);
      // Piercing blazing cyber-optic eyes
      drawRect(set, 55, 21 + bob, 6, 3, 255, 58, 22);
      drawRect(set, 57, 22 + bob, 3, 2, 255, 238, 120);
      drawRect(set, 67, 21 + bob, 6, 3, 255, 58, 22);
      drawRect(set, 68, 22 + bob, 3, 2, 255, 238, 120);
      // Steel mandible braces + snarling maw & serrated fangs
      drawRect(set, 55, 28 + bob, 18, 6, 36, 10, 14);
      drawCylRect(51, 27 + bob, 4, 8, 98, 108, 122, 74);
      drawCylRect(73, 27 + bob, 4, 8, 98, 108, 122, 75);
      for (let f = 0; f < 5; f++) {
        drawRect(set, 56 + f * 3.6, 28 + bob, 2, 3, 242, 236, 216);
        drawRect(set, 57 + f * 3.6, 32 + bob, 2, 2, 225, 218, 196);
      }

      // 6. RIGHT-SIDE HULKING CLAWED DEMON ARM & IRON GAUNTLET
      drawMuscleEllipse(97, 45 + bob, 9, 13, 146, 54, 50, 80);
      drawCylRect(93, 52 + bob, 14, 16, 124, 44, 42, 81);
      drawCylRect(92, 57 + bob, 16, 10, 74, 82, 96, 82); // Iron bracer
      drawCylRect(94, 59 + bob, 12, 3, 136, 144, 160, 83);
      // Sharp ivory talons
      drawRect(set, 93, 68 + bob, 3, 8, 228, 216, 188);
      drawRect(set, 98, 69 + bob, 3, 9, 240, 230, 204);
      drawRect(set, 103, 68 + bob, 3, 8, 228, 216, 188);

      // 7. LEFT-SIDE MASSIVE ARM-MOUNTED MULTI-BARREL ROTARY ROCKET CANNON
      drawMuscleEllipse(26, 40 + bob, 9, 11, 138, 50, 48, 90); // Heavy bicep
      drawCylRect(8, 45 + bob, 28, 21, 64, 72, 84, 91); // Main titanium cannon chassis
      drawCylRect(10, 46 + bob, 24, 4, 144, 154, 170, 92); // Top machined rail
      drawCylRect(4, 48 + bob, 9, 16, 36, 40, 48, 93); // Heavy muzzle brake
      drawRect(set, 4, 50 + bob, 5, 4, 16, 18, 22); // Upper bore
      drawRect(set, 4, 57 + bob, 5, 4, 16, 18, 22); // Lower bore
      // Glowing superheated cooling shroud vents
      for (let v = 0; v < 3; v++) {
        drawRect(set, 16 + v * 5, 53 + bob, 3, 8, 255, 130, 26);
        drawRect(set, 17 + v * 5, 55 + bob, 2, 4, 255, 228, 120);
      }

      if (pose === 'attack') {
        drawMuscleEllipse(7, 55 + bob, 12, 12, 255, 95, 18, 99);
        drawMuscleEllipse(6, 55 + bob, 7.5, 7.5, 255, 195, 48, 99);
        drawMuscleEllipse(5, 55 + bob, 3.5, 3.5, 255, 252, 210, 99);
      }
    });
    addOutline(arr, S, S);
    return arr;
  };

  // 256x256 High-Res Succubus Queen Easter-Egg Boss (tasteful stylized demonic queen with bat wings, curled horns, crimson armor, glowing heart core & magenta orbs)
  const makeSuccubus = (pose: 'walk0' | 'walk1' | 'attack' | 'corpse') => {
    const S = SUCCUBUS_SPRITE_SIZE; // 256
    const arr = createCanvasSprite(S, S, (set) => {
      const clampC = (v: number) => Math.max(0, Math.min(255, v | 0));
      const drawShadedEllipse = (
        cx: number,
        cy: number,
        rx: number,
        ry: number,
        r: number,
        g: number,
        b: number,
        seed = 41
      ) => {
        const minX = Math.floor(cx - rx - 1);
        const maxX = Math.ceil(cx + rx + 1);
        const minY = Math.floor(cy - ry - 1);
        const maxY = Math.ceil(cy + ry + 1);
        for (let py = minY; py <= maxY; py++) {
          for (let px = minX; px <= maxX; px++) {
            const dx = (px - cx) / rx;
            const dy = (py - cy) / ry;
            const d2 = dx * dx + dy * dy;
            if (d2 <= 1.0) {
              const f = 1.18 - d2 * 0.36 - dy * 0.14 + (hash2(px, py, seed) - 0.5) * 0.06;
              set(px, py, clampC(r * f), clampC(g * f), clampC(b * f));
            }
          }
        }
      };
      const drawCurve = (
        x0: number,
        y0: number,
        cx: number,
        cy: number,
        x1: number,
        y1: number,
        r0: number,
        r1: number,
        paint: (t: number, d: number, px: number, py: number) => [number, number, number]
      ) => {
        const steps = 84;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const mt = 1 - t;
          const bx = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
          const by = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
          const rad = r0 + (r1 - r0) * t;
          const ir = Math.ceil(rad);
          for (let oy = -ir; oy <= ir; oy++) {
            for (let ox = -ir; ox <= ir; ox++) {
              const d = Math.hypot(ox, oy);
              if (d <= rad) {
                const col = paint(t, d / Math.max(0.5, rad), (bx + ox) | 0, (by + oy) | 0);
                set(bx + ox, by + oy, col[0], col[1], col[2]);
              }
            }
          }
        }
      };
      const drawPolygonFill = (pts: ReadonlyArray<readonly [number, number]>, paint: (px: number, py: number) => [number, number, number]) => {
        let minY = S;
        let maxY = 0;
        for (const p of pts) {
          if (p[1] < minY) minY = Math.floor(p[1]);
          if (p[1] > maxY) maxY = Math.ceil(p[1]);
        }
        minY = Math.max(0, minY);
        maxY = Math.min(S - 1, maxY);
        for (let y = minY; y <= maxY; y++) {
          const xs: number[] = [];
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
              xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
            }
          }
          xs.sort((a, b) => a - b);
          for (let k = 0; k < xs.length - 1; k += 2) {
            const x0 = Math.max(0, Math.ceil(xs[k]));
            const x1 = Math.min(S - 1, Math.floor(xs[k + 1]));
            for (let x = x0; x <= x1; x++) {
              const c = paint(x, y);
              set(x, y, c[0], c[1], c[2]);
            }
          }
        }
      };

      if (pose === 'corpse') {
        drawShadedEllipse(128, 224, 96, 22, 148, 22, 74, 51);
        drawShadedEllipse(128, 214, 72, 18, 86, 24, 56, 52);
        drawShadedEllipse(112, 206, 24, 14, 178, 84, 114, 53);
        drawCurve(84, 204, 58, 186, 46, 172, 7, 2, () => [212, 182, 112]);
        drawShadedEllipse(138, 210, 14, 10, 245, 72, 172, 54);
        return;
      }

      const bob = pose === 'attack' ? -5 : pose === 'walk1' ? 4 : 0;
      const wingFlap = pose === 'walk1' ? -7 : pose === 'attack' ? -11 : 0;
      const stepL = pose === 'walk0' ? -5 : pose === 'walk1' ? 5 : 0;
      const stepR = -stepL;

      // 1. Outstretched Stylized Bat Wings (crimson-violet membranes + obsidian wing spars)
      drawPolygonFill(
        [
          [116, 102 + bob],
          [32, 40 + bob + wingFlap],
          [18, 92 + bob + wingFlap],
          [44, 128 + bob + wingFlap * 0.6],
          [72, 118 + bob],
          [92, 134 + bob],
        ],
        (px, py) => {
          const vein = Math.sin(px * 0.14 + py * 0.08) * 16;
          return [clampC(122 + vein), clampC(20 + vein * 0.2), clampC(66 + vein * 0.6)];
        }
      );
      drawPolygonFill(
        [
          [140, 102 + bob],
          [224, 40 + bob + wingFlap],
          [238, 92 + bob + wingFlap],
          [212, 128 + bob + wingFlap * 0.6],
          [184, 118 + bob],
          [164, 134 + bob],
        ],
        (px, py) => {
          const vein = Math.sin(px * 0.14 - py * 0.08) * 16;
          return [clampC(122 + vein), clampC(20 + vein * 0.2), clampC(66 + vein * 0.6)];
        }
      );
      drawCurve(116, 98 + bob, 72, 62 + bob + wingFlap * 0.7, 28, 42 + bob + wingFlap, 5.5, 2.2, () => [36, 22, 42]);
      drawCurve(140, 98 + bob, 184, 62 + bob + wingFlap * 0.7, 228, 42 + bob + wingFlap, 5.5, 2.2, () => [36, 22, 42]);

      // 2. Flowing barbed demonic tail
      drawCurve(136, 152 + bob, 196, 178 + bob, 208, 126 + bob, 4.5, 1.8, (t) => [
        clampC(164 + t * 55),
        42,
        clampC(86 + t * 65),
      ]);
      drawPolygonFill(
        [
          [208, 116 + bob],
          [222, 126 + bob],
          [208, 136 + bob],
          [200, 126 + bob],
        ],
        () => [244, 72, 148]
      );

      // 3. Tall Armored Boots & Crimson-Tinted Legs
      drawShadedEllipse(109, 176 + stepL * 0.6, 13, 28, 176, 86, 112, 61);
      drawShadedEllipse(147, 176 + stepR * 0.6, 13, 28, 176, 86, 112, 62);
      // Obsidian & crimson knee-high greaves with gold filigree
      drawShadedEllipse(108, 212 + stepL, 12, 26, 38, 26, 46, 63);
      drawShadedEllipse(148, 212 + stepR, 12, 26, 38, 26, 46, 64);
      drawRect(set, 97, 191 + stepL, 22, 5, 226, 172, 74);
      drawRect(set, 137, 191 + stepR, 22, 5, 226, 172, 74);
      drawShadedEllipse(106, 240 + stepL, 14, 7, 26, 18, 32, 65);
      drawShadedEllipse(150, 240 + stepR, 14, 7, 26, 18, 32, 66);

      // 4. Stylized Obsidian & Crimson Armored Corset / Battle Waist + Skirt Tassets
      drawPolygonFill(
        [
          [94, 148 + bob],
          [162, 148 + bob],
          [176, 184 + bob],
          [128, 170 + bob],
          [80, 184 + bob],
        ],
        (px, py) => {
          const trim = py > 172 + bob || Math.abs(px - 128) < 4;
          return trim ? [216, 164, 68] : [132, 20, 56];
        }
      );
      drawShadedEllipse(128, 132 + bob, 26, 28, 42, 24, 48, 71);
      drawShadedEllipse(128, 124 + bob, 22, 16, 62, 24, 58, 72);
      // Gold armored ribs & glowing magenta Heart-Core sigil
      drawCurve(104, 114 + bob, 128, 122 + bob, 152, 114 + bob, 2.2, 2.2, () => [228, 178, 78]);
      drawCurve(106, 130 + bob, 128, 138 + bob, 150, 130 + bob, 2.0, 2.0, () => [228, 178, 78]);
      drawShadedEllipse(121, 102 + bob, 13, 12, 178, 90, 116, 73);
      drawShadedEllipse(135, 102 + bob, 13, 12, 178, 90, 116, 74);
      // Armored crimson & gold bustier plates
      drawShadedEllipse(118, 106 + bob, 13, 11, 148, 22, 64, 75);
      drawShadedEllipse(138, 106 + bob, 13, 11, 148, 22, 64, 76);
      // Glowing magenta Heart Core in center chest
      drawShadedEllipse(124, 116 + bob, 6, 6, 255, 76, 184, 77);
      drawShadedEllipse(132, 116 + bob, 6, 6, 255, 76, 184, 78);
      drawPolygonFill(
        [
          [118, 117 + bob],
          [138, 117 + bob],
          [128, 128 + bob],
        ],
        () => [255, 190, 232]
      );

      // 5. Flowing Crimson-Plum Hair, Crowned Head & Curled Demoness Horns
      drawShadedEllipse(128, 76 + bob, 28, 34, 96, 16, 52, 80); // Back hair cascade
      drawShadedEllipse(128, 86 + bob, 10, 18, 176, 86, 112, 81); // Neck & collar
      drawShadedEllipse(128, 66 + bob, 19, 22, 196, 104, 130, 82); // Face
      // Sweeping crimson bangs
      drawCurve(110, 56 + bob, 128, 42 + bob, 148, 58 + bob, 8, 5, () => [146, 24, 68]);
      drawCurve(106, 64 + bob, 102, 84 + bob, 98, 102 + bob, 5, 2.5, () => [124, 18, 58]);
      drawCurve(150, 64 + bob, 154, 84 + bob, 158, 102 + bob, 5, 2.5, () => [124, 18, 58]);
      // Curled Obsidian & Gold Horns
      drawCurve(113, 50 + bob, 88, 22 + bob, 76, 40 + bob, 7.2, 1.8, (t) => [
        clampC(42 + t * 55),
        clampC(24 + t * 22),
        clampC(54 + t * 48),
      ]);
      drawCurve(143, 50 + bob, 168, 22 + bob, 180, 40 + bob, 7.2, 1.8, (t) => [
        clampC(42 + t * 55),
        clampC(24 + t * 22),
        clampC(54 + t * 48),
      ]);
      // Gold horn tiara
      drawPolygonFill(
        [
          [116, 48 + bob],
          [128, 36 + bob],
          [140, 48 + bob],
          [128, 52 + bob],
        ],
        () => [236, 184, 78]
      );
      // Glowing magenta eyes & dark lashes + smirk
      drawRect(set, 115, 64 + bob, 9, 4, 24, 10, 26);
      drawRect(set, 117, 65 + bob, 6, 3, 255, 78, 192);
      drawRect(set, 119, 65 + bob, 3, 2, 255, 232, 248);
      drawRect(set, 132, 64 + bob, 9, 4, 24, 10, 26);
      drawRect(set, 133, 65 + bob, 6, 3, 255, 78, 192);
      drawRect(set, 135, 65 + bob, 3, 2, 255, 232, 248);
      drawRect(set, 122, 77 + bob, 12, 3, 152, 22, 68);
      drawRect(set, 125, 77 + bob, 7, 2, 242, 106, 154);

      // 6. Slender Arms, Obsidian Pauldrons, Gauntlets & Glowing Heart-Energy Orbs
      drawShadedEllipse(96, 104 + bob, 11, 10, 48, 26, 56, 91);
      drawShadedEllipse(160, 104 + bob, 11, 10, 48, 26, 56, 92);
      if (pose === 'attack') {
        drawCurve(94, 108 + bob, 70, 112 + bob, 52, 92 + bob, 7.5, 5.5, () => [186, 96, 122]);
        drawCurve(162, 108 + bob, 186, 112 + bob, 204, 92 + bob, 7.5, 5.5, () => [186, 96, 122]);
        drawShadedEllipse(46, 86 + bob, 16, 16, 255, 52, 164, 93);
        drawShadedEllipse(46, 86 + bob, 9, 9, 255, 206, 240, 94);
        drawShadedEllipse(210, 86 + bob, 16, 16, 255, 52, 164, 95);
        drawShadedEllipse(210, 86 + bob, 9, 9, 255, 206, 240, 96);
      } else {
        drawCurve(94, 108 + bob, 78, 130 + bob, 74, 148 + bob, 7.5, 5.5, () => [186, 96, 122]);
        drawCurve(162, 108 + bob, 178, 130 + bob, 182, 148 + bob, 7.5, 5.5, () => [186, 96, 122]);
        drawShadedEllipse(74, 146 + bob, 7, 11, 38, 22, 48, 97);
        drawShadedEllipse(182, 146 + bob, 7, 11, 38, 22, 48, 98);
      }
    });
    addOutline(arr, S, S, 24, 10, 28);
    return arr;
  };

  return {
    trooper: {
      walk0: makeTrooper('walk0'),
      walk1: makeTrooper('walk1'),
      attack: makeTrooper('attack'),
      corpse: makeTrooper('corpse'),
    },
    imp: {
      walk0: makeImp('walk0'),
      walk1: makeImp('walk1'),
      attack: makeImp('attack'),
      corpse: makeImp('corpse'),
    },
    pinky: {
      walk0: makePinky('walk0'),
      walk1: makePinky('walk1'),
      attack: makePinky('attack'),
      corpse: makePinky('corpse'),
    },
    baron: {
      walk0: makeBaron('walk0'),
      walk1: makeBaron('walk1'),
      attack: makeBaron('attack'),
      corpse: makeBaron('corpse'),
    },
    cyberdemon: {
      walk0: makeCyberdemon('walk0'),
      walk1: makeCyberdemon('walk1'),
      attack: makeCyberdemon('attack'),
      corpse: makeCyberdemon('corpse'),
    },
    succubus: {
      walk0: buildSuccubusSprite('walk0'),
      walk1: buildSuccubusSprite('walk1'),
      attack: buildSuccubusSprite('attackFan'),
      corpse: buildSuccubusSprite('corpse'),
    },
    helllord: {
      walk0: buildHelllordSprite('walk0'),
      walk1: buildHelllordSprite('walk1'),
      attack: buildHelllordSprite('attackFireball'),
      corpse: buildHelllordSprite('corpse'),
    },
    v2: {
      walk0: buildV2Sprite('walk0'),
      walk1: buildV2Sprite('walk1'),
      attack: buildV2Sprite('attackShotgun'),
      corpse: buildV2Sprite('corpse'),
    },
  };
}

type SuccubusPose =
  | 'walk0'
  | 'flapMid'
  | 'walk1'
  | 'flapDown'
  | 'walk2'
  | 'flapUp'
  | 'attackFan'
  | 'attackPincer'
  | 'attackRadial'
  | 'shieldPose'
  | 'corpse';

const SUCCUBUS_EXACT_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [16, 16, 16],
  [49, 48, 64],
  [95, 1, 1],
  [145, 32, 0],
  [97, 96, 112],
  [161, 160, 176],
  [64, 0, 0],
  [224, 95, 0],
  [192, 160, 163],
  [240, 208, 211],
  [160, 128, 131],
  [128, 96, 98],
  [96, 64, 67],
  [253, 251, 251],
  [51, 52, 52],
  [174, 145, 147],
  [144, 118, 119],
  [202, 173, 175],
  [173, 173, 186],
  [117, 116, 130],
  [77, 76, 90],
  [43, 43, 43],
];

const SUCCUBUS_EXACT_CODES = '0123456789abcdefghijkl';

const SUCCUBUS_EXACT_GRID: ReadonlyArray<string> = [
  '0011..............................1100',
  '.222111...........22...........111222.',
  '..23220114.......2532.......41102232..',
  '...233333144.....5664.....441222332...',
  '...23333333145...6736...54122233332...',
  '....2333333000...3363...0002333332....',
  '....2333300201..236832..1020033332....',
  '....23300220201.368962.10202200332....',
  '.....0022330220236aa62202203322002....',
  '...00223330232263b66b36223203332200...',
  '..022233330233b.38bb83.b332033332220..',
  '......233023338ab3998ba833320332......',
  '.......20223318ba3999ab81332202.......',
  '.......20222211c9d88d9c11222202.......',
  '.......022...110890098011...220.......',
  '.......0.....100000000001.....0.......',
  '.............000001100000.............',
  '.............00.000400.00.............',
  '............110..01110.011............',
  '............410..00410.014............',
  '...........410..b001ef..014...........',
  '...........400..a80ef9g.004...........',
  '..........41...gh9ff99b...14..........',
  '.........440...ffh999hb...044.........',
  '.........100...h9chhhba...001.........',
  '.........0.0...89gcch9a...0.0.........',
  '........0......89hcg9hg......0........',
  '...............b9hchiij...............',
  '...............5ghcikkk...............',
  '...............eig51441...............',
  '...............eej04441...............',
  '...............lk04441................',
  '...............0104441................',
  '...............0104441................',
  '...............000451.................',
  '...............000550.................',
  '...............000540.................',
  '...............000000.................',
  '...............000010.................',
  '................00010.................',
  '................00110.................',
  '................00110.................',
  '................00110.................',
  '.................0110.................',
  '.................010..................',
  '.................010..................',
  '.................010..................',
  '................10110.................',
  '................10110.................',
  '...............1101410................',
  '..............11100440................',
  '..............000.01540...............',
  '...................0000...............',
];

function buildSuccubusSprite(pose: SuccubusPose): Uint32Array {
  const S = SUCCUBUS_SPRITE_SIZE; // 256
  return createCanvasSprite(S, S, (set) => {
    const rows = SUCCUBUS_EXACT_GRID.length; // 53
    const cols = SUCCUBUS_EXACT_GRID[0].length; // 38
    const scale = 4;

    if (pose === 'corpse') {
      // Sprite de Lusty derrotada (256x256)
      const re = /(\d*)([.a-p])/g;
      let match: RegExpExecArray | null;
      let pos = 0;
      const total = S * S;
      while ((match = re.exec(SUCCUBUS_CORPSE_RLE)) !== null && pos < total) {
        const count = match[1] ? Number(match[1]) : 1;
        const token = match[2];
        const palIdx = token === '.' ? -1 : SUCCUBUS_CORPSE_CODES.indexOf(token);
        const end = Math.min(total, pos + count);
        if (palIdx >= 0) {
          const [pr, pg, pb] = SUCCUBUS_CORPSE_PALETTE[palIdx];
          for (let idx = pos; idx < end; idx++) {
            set(idx % S, (idx / S) | 0, pr, pg, pb);
          }
        }
        pos = end;
      }
      return;
    }

    let tipShiftL = 0;
    let tipShiftR = 0;
    let wingTuck = 0;
    let bodyLiftPx = 0;

    switch (pose) {
      case 'walk0':
        // High wing upstroke — 100% exact original silhouette from SUCCUBUS_EXACT_GRID
        tipShiftL = 0;
        tipShiftR = 0;
        wingTuck = 0;
        bodyLiftPx = 0;
        break;
      case 'flapMid':
        // Mid wing downstroke + rising aerial body lift
        tipShiftL = 3.4;
        tipShiftR = 3.4;
        wingTuck = 0.8;
        bodyLiftPx = -4;
        break;
      case 'walk1':
        // Strong wing downstroke + hover climb
        tipShiftL = 6.6;
        tipShiftR = 6.6;
        wingTuck = 1.6;
        bodyLiftPx = -9;
        break;
      case 'flapDown':
        // Deepest wing tuck at peak flight thrust + knees tucked for aerial glide
        tipShiftL = 9.0;
        tipShiftR = 9.0;
        wingTuck = 2.3;
        bodyLiftPx = -12;
        break;
      case 'walk2':
        // Asymmetric banked flight recovery + opposite leg stride
        tipShiftL = 4.6;
        tipShiftR = 2.4;
        wingTuck = 0.9;
        bodyLiftPx = -7;
        break;
      case 'flapUp':
        // Steep wing upstroke recovery swoop before next beat
        tipShiftL = -1.4;
        tipShiftR = 1.1;
        wingTuck = -0.5;
        bodyLiftPx = -3;
        break;
      case 'attackFan':
        // Spread legs + joined hands forward energy fan
        tipShiftL = -1.6;
        tipShiftR = -1.6;
        wingTuck = -0.5;
        bodyLiftPx = -8;
        break;
      case 'attackPincer':
        // Wide banked attack stance + joined hands channeling pincer bolts
        tipShiftL = -2.2;
        tipShiftR = 4.6;
        wingTuck = 0.4;
        bodyLiftPx = -6;
        break;
      case 'attackRadial':
        // Peak hover power stance: legs wide open + hands raised together at chest
        tipShiftL = 5.4;
        tipShiftR = 5.4;
        wingTuck = 1.2;
        bodyLiftPx = -12;
        break;
      case 'shieldPose':
        tipShiftL = 4.4;
        tipShiftR = 4.4;
        wingTuck = 1.0;
        bodyLiftPx = -6;
        break;
    }

    const ox = Math.floor((S - cols * scale) / 2); // 52
    const oy = S - rows * scale + bodyLiftPx; // 44 + flight hover lift

    const drawGridRgb = (c: number, r: number, rOffPx: number, pr: number, pg: number, pb: number) => {
      const bx = ox + Math.round(c) * scale;
      const by = oy + Math.round(r) * scale + rOffPx;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          set(bx + dx, by + dy, pr, pg, pb);
        }
      }
    };

    const drawPalCell = (c: number, r: number, palIdx: number, xShiftPx = 0, yShiftPx = 0) => {
      const [pr, pg, pb] = SUCCUBUS_EXACT_PALETTE[palIdx];
      const bx = ox + Math.round(c) * scale + xShiftPx;
      const by = oy + Math.round(r) * scale + yShiftPx;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          set(bx + dx, by + dy, pr, pg, pb);
        }
      }
    };

    const drawCell = (c: number, r: number, xShiftPx: number, yShiftPx: number, bridgeDownPx = 0) => {
      const ch = SUCCUBUS_EXACT_GRID[r][c];
      if (ch === '.') return;
      const idx = SUCCUBUS_EXACT_CODES.indexOf(ch);
      if (idx < 0) return;
      drawPalCell(c, r, idx, xShiftPx, yShiftPx);
      if (bridgeDownPx > 0) {
        drawPalCell(c, r, idx, xShiftPx, yShiftPx + bridgeDownPx);
      }
    };

    // Pass 1: Flapping crimson bat wings behind torso (rows 0..15, cols 0..12 & 25..37)
    // Plus subtle inner crimson wing membrane behind waist/arms during active wingbeats
    if (pose !== 'walk0') {
      const membraneDrop = Math.round(Math.max(0, (tipShiftL + tipShiftR) * 0.25) * scale);
      for (let r = 16; r <= 21; r++) {
        const span = Math.max(0, 22 - r);
        for (let off = 0; off < span; off++) {
          drawPalCell(13 - Math.floor(off / 2), r, off === span - 1 ? 0 : 6, 0, membraneDrop);
          drawPalCell(24 + Math.floor(off / 2), r, off === span - 1 ? 0 : 6, 0, membraneDrop);
        }
      }
    }

    for (let r = 0; r <= 15; r++) {
      for (let c = 0; c <= 12; c++) {
        const wingRatio = Math.pow((13 - c) / 13, 1.12);
        const yShiftPx = Math.round(tipShiftL * wingRatio * scale);
        const xShiftPx = Math.round(wingTuck * wingRatio * scale);
        const bridge = Math.abs(tipShiftL) >= 5.5 && r < 15 ? 2 : 0;
        drawCell(c, r, xShiftPx, yShiftPx, bridge);
      }
      for (let c = 25; c < cols; c++) {
        const wingRatio = Math.pow((c - 24) / 13, 1.12);
        const yShiftPx = Math.round(tipShiftR * wingRatio * scale);
        const xShiftPx = -Math.round(wingTuck * wingRatio * scale);
        const bridge = Math.abs(tipShiftR) >= 5.5 && r < 15 ? 2 : 0;
        drawCell(c, r, xShiftPx, yShiftPx, bridge);
      }
    }

    // Articulated leg helper preserving original pale thighs + dark metallic charcoal boots from SUCCUBUS_EXACT_PALETTE
    const drawArticulatedLeg = (
      isRight: boolean,
      baseC: number,
      spreadOut: number,
      kneeArc: number,
      liftRows: number
    ) => {
      const endRow = (isRight ? 52 : 51) - liftRows;
      const totalSpan = Math.max(1, endRow - 29);
      for (let r = 29; r <= endRow; r++) {
        const t = (r - 29) / totalSpan;
        const dir = isRight ? 1 : -1;
        const center = baseC + dir * spreadOut * Math.pow(t, 0.85) + kneeArc * Math.sin(t * Math.PI);
        const c0 = Math.round(center);

        if (r <= 34) {
          // Pale upper thigh matching SUCCUBUS_EXACT_GRID rows 29..33
          drawPalCell(c0 - 1, r, 15);
          drawPalCell(c0, r, 9);
          drawPalCell(c0 + 1, r, r <= 31 ? 8 : 10);
        } else if (r >= endRow - 2) {
          // Original pointed dark metallic boot foot
          const footShift = isRight ? 0 : -1;
          drawPalCell(c0 - 1 + footShift, r, 0);
          drawPalCell(c0 + footShift, r, r === endRow ? 0 : 1);
          drawPalCell(c0 + 1 + footShift, r, 0);
          if (r >= endRow - 1) {
            drawPalCell(c0 + (isRight ? 2 : -2), r, 0);
          }
        } else {
          // Original charcoal/metallic stocking & boot silhouette
          const core = r < 40 ? 1 : 4;
          drawPalCell(c0 - 1, r, 0);
          drawPalCell(c0, r, core);
          drawPalCell(c0 + 1, r, r % 4 === 0 ? 14 : 0);
        }
      }
    };

    // Articulated arm helper matching original pale upper arm + dark metallic gauntlet & claws
    const drawArmSegment = (
      c0: number,
      r0: number,
      c1: number,
      r1: number,
      palCore: number,
      palEdge: number
    ) => {
      const steps = Math.max(4, Math.ceil(Math.hypot(c1 - c0, r1 - r0) * 2));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const cc = Math.round(c0 + (c1 - c0) * u);
        const rr = Math.round(r0 + (r1 - r0) * u);
        drawPalCell(cc, rr, palCore);
        drawPalCell(cc + (c1 >= c0 ? -1 : 1), rr, palEdge);
      }
    };

    const drawArticulatedArm = (
      isRight: boolean,
      elbowC: number,
      elbowR: number,
      handC: number,
      handR: number
    ) => {
      const shC = isRight ? 24 : 13;
      const shR = 17;
      drawPalCell(shC, shR, 0);
      drawPalCell(isRight ? shC + 1 : shC - 1, shR, 0);
      drawArmSegment(shC, shR, elbowC, elbowR, 9, 15);
      drawArmSegment(elbowC, elbowR, handC, handR, 1, 0);
      drawPalCell(handC, handR, 4);
      drawPalCell(handC + (isRight ? -1 : 1), handR, 0);
      drawPalCell(handC, handR + 1, 0);
    };

    // Pass 2: Legs — walk0 preserves 100% original SUCCUBUS_EXACT_GRID rows 29..52; flight & attacks animate dynamically
    switch (pose) {
      case 'walk0':
        for (let r = 29; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            drawCell(c, r, 0, 0);
          }
        }
        break;
      case 'flapMid':
        drawArticulatedLeg(false, 16, 2.0, -0.7, 2);
        drawArticulatedLeg(true, 20, 1.5, 0.4, 0);
        break;
      case 'walk1':
        drawArticulatedLeg(false, 16, 3.0, 1.2, 3);
        drawArticulatedLeg(true, 20, 2.2, -0.9, 1);
        break;
      case 'flapDown':
        // High tucked aerial hover knees at peak downstroke lift
        drawArticulatedLeg(false, 16, 3.6, 2.0, 5);
        drawArticulatedLeg(true, 20, 3.6, -2.0, 4);
        break;
      case 'walk2':
        drawArticulatedLeg(false, 16, 1.6, -0.9, 0);
        drawArticulatedLeg(true, 20, 3.2, 1.2, 3);
        break;
      case 'flapUp':
        // Streamlined trailing legs during upward recovery swoop
        drawArticulatedLeg(false, 16.5, 2.5, -0.5, 2);
        drawArticulatedLeg(true, 20.5, 2.8, 0.7, 3);
        break;
      case 'attackFan':
        drawArticulatedLeg(false, 16, 5.6, 0.7, 1);
        drawArticulatedLeg(true, 20, 5.6, -0.7, 1);
        break;
      case 'attackPincer':
        drawArticulatedLeg(false, 16, 6.2, 0.9, 2);
        drawArticulatedLeg(true, 20, 6.2, -0.9, 2);
        break;
      case 'attackRadial':
        drawArticulatedLeg(false, 16, 6.8, 0.6, 2);
        drawArticulatedLeg(true, 20, 6.8, -0.6, 2);
        break;
      case 'shieldPose':
        drawArticulatedLeg(false, 16, 4.2, 0.4, 1);
        drawArticulatedLeg(true, 20, 4.2, -0.4, 1);
        break;
    }

    // Pass 3: Exact original head, horns, hair, shoulders, and black corset from SUCCUBUS_EXACT_GRID (rows 0..28)
    for (let r = 0; r <= 28; r++) {
      for (let c = 0; c < cols; c++) {
        const isWingCell = r <= 15 && (c <= 12 || c >= 25);
        const isArmCell = pose !== 'walk0' && r >= 17 && r <= 26 && (c <= 14 || c >= 23);
        if (isWingCell || isArmCell) continue;
        drawCell(c, r, 0, 0);
      }
    }

    // Pass 4: Animated arms for flight/movement strides & joined-hand energy attacks (walk0 keeps original outstretched grid arms)
    switch (pose) {
      case 'walk0':
        break;
      case 'flapMid':
        drawArticulatedArm(false, 11, 19, 9, 22);
        drawArticulatedArm(true, 26, 21, 28, 25);
        break;
      case 'walk1':
        // Arms swept wider & back during wing downstroke thrust
        drawArticulatedArm(false, 9, 19, 6, 21);
        drawArticulatedArm(true, 28, 19, 31, 21);
        break;
      case 'flapDown':
        // Streamlined aerodynamic arms pulled back along hips at peak glide
        drawArticulatedArm(false, 11, 22, 9, 26);
        drawArticulatedArm(true, 26, 22, 28, 26);
        break;
      case 'walk2':
        drawArticulatedArm(false, 11, 21, 9, 25);
        drawArticulatedArm(true, 26, 19, 28, 22);
        break;
      case 'flapUp':
        // Arms rising upward with wings on upstroke recovery
        drawArticulatedArm(false, 10, 17, 8, 15);
        drawArticulatedArm(true, 27, 17, 29, 15);
        break;
      case 'attackFan':
        drawArticulatedArm(false, 11, 20, 17, 22);
        drawArticulatedArm(true, 26, 20, 20, 22);
        drawGridRgb(18, 21, 0, 242, 34, 138);
        drawGridRgb(19, 21, 0, 242, 34, 138);
        drawGridRgb(18, 22, 0, 255, 220, 244);
        drawGridRgb(19, 22, 0, 255, 220, 244);
        drawGridRgb(18, 23, 0, 255, 76, 172);
        drawGridRgb(19, 23, 0, 255, 76, 172);
        break;
      case 'attackPincer':
        drawArticulatedArm(false, 11, 19, 17, 21);
        drawArticulatedArm(true, 26, 19, 20, 21);
        drawGridRgb(18, 20, 0, 255, 72, 176);
        drawGridRgb(19, 20, 0, 255, 72, 176);
        drawGridRgb(18, 21, 0, 255, 232, 248);
        drawGridRgb(19, 21, 0, 255, 232, 248);
        drawGridRgb(17, 22, 0, 235, 36, 128);
        drawGridRgb(20, 22, 0, 235, 36, 128);
        break;
      case 'attackRadial':
        drawArticulatedArm(false, 11, 18, 17, 19);
        drawArticulatedArm(true, 26, 18, 20, 19);
        drawGridRgb(18, 18, 0, 255, 92, 188);
        drawGridRgb(19, 18, 0, 255, 92, 188);
        drawGridRgb(18, 19, 0, 255, 242, 252);
        drawGridRgb(19, 19, 0, 255, 242, 252);
        drawGridRgb(18, 20, 0, 242, 34, 138);
        drawGridRgb(19, 20, 0, 242, 34, 138);
        break;
      case 'shieldPose':
        drawArticulatedArm(false, 12, 20, 17, 20);
        drawArticulatedArm(true, 25, 20, 20, 20);
        drawGridRgb(18, 19, 0, 196, 112, 255);
        drawGridRgb(19, 19, 0, 196, 112, 255);
        drawGridRgb(18, 20, 0, 245, 212, 255);
        drawGridRgb(19, 20, 0, 245, 212, 255);
        break;
    }
  });
}

type HelllordPose = 'walk0' | 'walk1' | 'attackFireball' | 'attackClaw' | 'attackInfernal' | 'corpse';

let decodedHelllordGrid: Int8Array | null = null;

function decodeHelllordGrid(): Int8Array {
  if (decodedHelllordGrid) return decodedHelllordGrid;
  const total = HELLLORD_SPRITE_SIZE * HELLLORD_SPRITE_SIZE;
  const grid = new Int8Array(total).fill(-1);
  const re = /(\d*)([.a-r])/g;
  let match: RegExpExecArray | null;
  let pos = 0;
  while ((match = re.exec(HELLLORD_RLE)) !== null && pos < total) {
    const count = match[1] ? Number(match[1]) : 1;
    const token = match[2];
    const palIdx = token === '.' ? -1 : HELLLORD_CODES.indexOf(token);
    const end = Math.min(total, pos + count);
    for (let i = pos; i < end; i++) {
      grid[i] = palIdx;
    }
    pos = end;
  }
  decodedHelllordGrid = grid;
  return grid;
}

function buildHelllordSprite(pose: HelllordPose): Uint32Array {
  const S = HELLLORD_SPRITE_SIZE; // 256
  const baseGrid = decodeHelllordGrid();

  return createCanvasSprite(S, S, (set) => {
    if (pose === 'corpse') {
      // Collapsed charred silhouette flattened on the volcanic arena floor
      for (let y = 0; y < S; y++) {
        const ny = S - 1 - Math.round((S - 1 - y) * 0.28) - 18;
        if (ny < 0 || ny >= S) continue;
        for (let x = 0; x < S; x++) {
          const palIdx = baseGrid[y * S + x];
          if (palIdx < 0) continue;
          const [r, g, b] = HELLLORD_PALETTE[palIdx];
          set(x, ny, (r * 0.62) | 0, (g * 0.54) | 0, (b * 0.54) | 0);
        }
      }
      return;
    }

    const yOffset =
      pose === 'walk1'
        ? -5
        : pose === 'attackInfernal'
        ? -10
        : pose === 'attackFireball'
        ? -4
        : pose === 'attackClaw'
        ? -2
        : 0;

    // 1. Copy exact pixel-art Helllord raster (walk0 is 100% unmodified; attack poses shift limbs/claws)
    for (let y = 0; y < S; y++) {
      const rowOff = y * S;
      for (let x = 0; x < S; x++) {
        const palIdx = baseGrid[rowOff + x];
        if (palIdx < 0) continue;
        let [r, g, b] = HELLLORD_PALETTE[palIdx];

        let tx = x;
        let ty = y + yOffset;

        if (pose === 'attackFireball' || pose === 'attackInfernal') {
          // Raise outer arms & claws upward while channeling fireballs
          const isLeftArm = x < 68 && y > 72 && y < 176;
          const isRightArm = x > 186 && y > 72 && y < 176;
          if (isLeftArm) {
            const reach = (68 - x) / 68;
            ty -= Math.round(reach * 22);
            tx += Math.round(reach * 4);
          } else if (isRightArm) {
            const reach = (x - 186) / 70;
            ty -= Math.round(reach * 22);
            tx -= Math.round(reach * 4);
          }
          // Brighten fiery eyes, crown sigil, and grinning fangs during fireball cast
          if (r > 170 && g < 115) {
            r = Math.min(255, r + 35);
            g = Math.min(255, g + 55);
            b = Math.min(255, b + 20);
          }
        } else if (pose === 'attackClaw') {
          // Sweeping lunge & forward right-hand claw slash
          const isRightClaw = x > 170 && y > 70 && y < 185;
          const isLeftClaw = x < 84 && y > 70 && y < 185;
          if (isRightClaw) {
            tx -= Math.round(((x - 170) / 86) * 24);
            ty -= Math.round(((y - 70) / 115) * 14);
          } else if (isLeftClaw) {
            tx -= 6;
            ty += 6;
          }
        } else if (pose === 'walk1') {
          // Subtle hovering ember pulse on molten eyes & crown sigils
          if (r > 185 && g < 105) {
            r = Math.min(255, r + 24);
            g = Math.min(255, g + 28);
          }
        }

        if (tx >= 0 && tx < S && ty >= 0 && ty < S) {
          set(tx, ty, r, g, b);
        }
      }
    }

    // 2. Dynamic Fireball / Infernal Storm Orbs wreathed around raised claws
    if (pose === 'attackFireball' || pose === 'attackInfernal') {
      const orbs: ReadonlyArray<readonly [number, number, number]> =
        pose === 'attackInfernal'
          ? [
              [34, 92 + yOffset, 18],
              [222, 92 + yOffset, 18],
              [128, 30 + yOffset, 15],
            ]
          : [
              [36, 98 + yOffset, 15],
              [220, 98 + yOffset, 15],
            ];
      for (const [ox, oy, rad] of orbs) {
        drawEllipse(set, ox, oy, rad, rad, 224, 48, 12);
        drawEllipse(set, ox, oy, rad * 0.68, rad * 0.68, 255, 148, 26);
        drawEllipse(set, ox, oy, rad * 0.36, rad * 0.36, 255, 242, 168);
      }
    }

    // 3. Visceral diagonal Crimson-Orange Claw Slash streaks ("arañazo") when close to player
    if (pose === 'attackClaw') {
      for (let slashIdx = -1; slashIdx <= 1; slashIdx++) {
        const yBias = slashIdx * 24;
        for (let t = 0; t <= 92; t++) {
          const u = t / 92;
          const sx = Math.round(78 + u * 116);
          const sy = Math.round(82 + yBias + u * 78 - Math.sin(u * Math.PI) * 14);
          const thick = Math.max(1, Math.round(Math.sin(u * Math.PI) * 4.5));
          for (let dy = -thick; dy <= thick; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const core = Math.abs(dy) <= 1;
              set(
                sx + dx,
                sy + dy,
                255,
                core ? 215 : 88,
                core ? 132 : 24
              );
            }
          }
        }
      }
    }
  });
}

type V2Pose =
  | 'walk0'
  | 'walk1'
  | 'flapUp'
  | 'flapDown'
  | 'attackShotgun'
  | 'attackDash'
  | 'attackOrb'
  | 'corpse';

let decodedV2IdleGrid: Int8Array | null = null;
let decodedV2AimGrid: Int8Array | null = null;

function decodeV2Grid(which: 'idle' | 'aim'): Int8Array {
  if (which === 'idle' && decodedV2IdleGrid) return decodedV2IdleGrid;
  if (which === 'aim' && decodedV2AimGrid) return decodedV2AimGrid;
  const src = which === 'idle' ? V2_IDLE_RLE : V2_AIM_RLE;
  const total = V2_SPRITE_SIZE * V2_SPRITE_SIZE;
  const grid = new Int8Array(total).fill(-1);
  const re = /(\d*)([.a-p])/g;
  let match: RegExpExecArray | null;
  let pos = 0;
  while ((match = re.exec(src)) !== null && pos < total) {
    const count = match[1] ? Number(match[1]) : 1;
    const token = match[2];
    const palIdx = token === '.' ? -1 : V2_CODES.indexOf(token);
    const end = Math.min(total, pos + count);
    for (let i = pos; i < end; i++) {
      grid[i] = palIdx;
    }
    pos = end;
  }
  if (which === 'idle') decodedV2IdleGrid = grid;
  else decodedV2AimGrid = grid;
  return grid;
}

function buildV2Sprite(pose: V2Pose): Uint32Array {
  const S = V2_SPRITE_SIZE; // 256
  const useAim = pose === 'walk1' || pose === 'attackShotgun' || pose === 'attackDash';
  const baseGrid = decodeV2Grid(useAim ? 'aim' : 'idle');

  return createCanvasSprite(S, S, (set) => {
    if (pose === 'corpse') {
      for (let y = 0; y < S; y++) {
        const ny = S - 1 - Math.round((S - 1 - y) * 0.24) - 16;
        if (ny < 0 || ny >= S) continue;
        for (let x = 0; x < S; x++) {
          const palIdx = baseGrid[y * S + x];
          if (palIdx < 0) continue;
          const [r, g, b] = V2_PALETTE[palIdx];
          set(x, ny, (r * 0.62) | 0, (g * 0.56) | 0, (b * 0.56) | 0);
        }
      }
      return;
    }

    const yOffset =
      pose === 'flapUp'
        ? -6
        : pose === 'flapDown'
        ? 4
        : pose === 'attackOrb'
        ? -8
        : pose === 'attackDash'
        ? -2
        : 0;
    const flapDelta =
      pose === 'flapUp'
        ? -14
        : pose === 'flapDown'
        ? 15
        : pose === 'attackOrb'
        ? -12
        : 0;

    // Pass 1: Draw flapping golden wing blades & metallic wing-mounts
    // Pass 2: Draw crisp red-armor chassis on top so body silhouette never tears
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < S; y++) {
        const rowOff = y * S;
        for (let x = 0; x < S; x++) {
          const palIdx = baseGrid[rowOff + x];
          if (palIdx < 0) continue;
          // Palette indices 10..13 are golden-amber wings + head eye; exclude head eye (center x~128, y<=60)
          const isHeadEye = Math.abs(x - 128) <= 22 && y <= 60;
          const isWingBlade = palIdx >= 10 && palIdx <= 13 && !isHeadEye;
          if ((pass === 0 && !isWingBlade) || (pass === 1 && isWingBlade)) continue;

          let [r, g, b] = V2_PALETTE[palIdx];
          let tx = x;
          let ty = y + yOffset;

          if (isWingBlade && flapDelta !== 0) {
            const distFromSpine = Math.min(1, Math.abs(x - 128) / 118);
            ty += Math.round(flapDelta * (0.25 + distFromSpine * 0.95));
            const tuckSign = x < 128 ? 1 : -1;
            tx += Math.round(tuckSign * Math.abs(flapDelta) * 0.16 * distFromSpine);
            // Brighten wing plasma edges during vigorous flap or overdrive
            if (pose === 'flapUp' || pose === 'attackOrb') {
              r = 255;
              g = Math.min(255, g + 26);
              b = Math.min(255, b + 36);
            }
          }

          if ((pose === 'attackOrb' || pose === 'attackDash' || pose === 'attackShotgun') && isHeadEye) {
            r = 255;
            g = 248;
            b = 148;
          }

          if (tx >= 0 && tx < S && ty >= 0 && ty < S) {
            set(tx, ty, r, g, b);
            if (isWingBlade && flapDelta !== 0 && ty + 1 < S) {
              set(tx, ty + 1, r, g, b);
            }
          }
        }
      }
    }

    // Boot thruster flames while hovering/flying in high-speed aerial poses
    if (pose === 'flapUp' || pose === 'flapDown' || pose === 'walk1' || pose === 'attackDash' || pose === 'attackOrb') {
      const boots: ReadonlyArray<readonly [number, number]> = useAim ? [
        [104, 240 + yOffset],
        [142, 242 + yOffset],
      ] : [
        [102, 242 + yOffset],
        [168, 240 + yOffset],
      ];
      for (const [bx, by] of boots) {
        drawEllipse(set, bx, by + 3, 7, 9, 255, 138, 24);
        drawEllipse(set, bx, by + 1, 4, 6, 255, 232, 118);
      }
    }

    // Shotgun muzzle blast on aim-shotgun attack
    if (pose === 'attackShotgun') {
      drawEllipse(set, 44, 138, 20, 14, 255, 110, 20);
      drawEllipse(set, 44, 138, 12, 8, 255, 208, 64);
      drawEllipse(set, 44, 138, 5, 4, 255, 252, 210);
    }

    // Speed-dash crimson/gold afterimage slash + knuckleblaster shockwave punch
    if (pose === 'attackDash') {
      for (let i = 0; i < 6; i++) {
        const sy = 64 + i * 28;
        drawRect(set, 168 + (i % 2) * 14, sy, 68, 4, 242, 54, 42);
        drawRect(set, 184 + (i % 2) * 10, sy + 1, 46, 2, 255, 214, 72);
      }
      drawEllipse(set, 48, 146, 18, 18, 255, 78, 32);
      drawEllipse(set, 48, 146, 11, 11, 255, 204, 68);
      drawEllipse(set, 48, 146, 5, 5, 255, 250, 210);
    }

    // Wing overdrive golden coin/core bursts for radial barrage
    if (pose === 'attackOrb') {
      const flarePts: ReadonlyArray<readonly [number, number]> = [
        [36, 44],
        [220, 44],
        [26, 96],
        [230, 96],
        [128, 36],
      ];
      for (const [fx, fy] of flarePts) {
        drawEllipse(set, fx, fy, 11, 11, 255, 168, 24);
        drawEllipse(set, fx, fy, 6, 6, 255, 246, 148);
      }
    }
  });
}

function buildPickups(): Record<PickupKind, Uint32Array> {
  const wrap = (draw: (set: PixelSetter) => void) => {
    const arr = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, draw);
    addOutline(arr, SPRITE_SIZE, SPRITE_SIZE);
    return arr;
  };

  const medkit = wrap((set) => {
    drawRect(set, 7, 15, 18, 13, 210, 215, 222);
    drawRect(set, 9, 17, 14, 9, 244, 246, 250);
    drawRect(set, 15, 18, 2, 7, 215, 30, 36);
    drawRect(set, 12, 20, 8, 3, 215, 30, 36);
  });
  const armor = wrap((set) => {
    drawRect(set, 8, 12, 16, 16, 30, 148, 86);
    drawRect(set, 10, 14, 12, 12, 58, 212, 124);
    drawRect(set, 12, 11, 8, 3, 24, 94, 58);
  });
  const shells = wrap((set) => {
    drawRect(set, 8, 17, 16, 11, 186, 34, 34);
    drawRect(set, 8, 17, 16, 3, 238, 196, 52);
    drawRect(set, 10, 21, 12, 5, 145, 24, 24);
  });
  const bullets = wrap((set) => {
    drawRect(set, 11, 16, 10, 12, 148, 118, 42);
    drawRect(set, 12, 13, 8, 3, 238, 202, 72);
  });
  const cells = wrap((set) => {
    drawRect(set, 9, 14, 14, 14, 44, 82, 124);
    drawRect(set, 12, 17, 8, 8, 65, 235, 255);
  });
  const chaingun = wrap((set) => {
    drawRect(set, 5, 17, 22, 8, 58, 64, 72);
    drawRect(set, 16, 18, 12, 5, 148, 158, 170);
    drawRect(set, 10, 14, 8, 4, 212, 168, 44);
  });
  const plasma = wrap((set) => {
    drawRect(set, 5, 16, 22, 9, 48, 62, 96);
    drawRect(set, 11, 18, 13, 4, 65, 228, 255);
  });
  const barrel = wrap((set) => {
    drawRect(set, 8, 8, 16, 22, 62, 78, 70);
    drawRect(set, 10, 9, 12, 20, 86, 106, 94);
    drawRect(set, 10, 8, 12, 3, 85, 248, 88);
    drawRect(set, 8, 16, 16, 4, 225, 162, 32);
    drawRect(set, 8, 25, 16, 2, 46, 56, 52);
  });

  return { medkit, armor, shells, bullets, cells, chaingun, plasma, barrel };
}

function buildProjectiles(): GameAssets['projectiles'] {
  const fireball = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
    drawEllipse(set, 16, 16, 6, 6, 245, 84, 18);
    drawEllipse(set, 16, 16, 4, 4, 255, 190, 48);
    drawEllipse(set, 16, 16, 2, 2, 255, 252, 205);
  });
  const plasma = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
    drawEllipse(set, 16, 16, 6, 6, 38, 178, 255);
    drawEllipse(set, 16, 16, 3.5, 3.5, 210, 252, 255);
  });
  const baron_orb = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
    drawEllipse(set, 16, 16, 6.5, 6.5, 48, 210, 72);
    drawEllipse(set, 16, 16, 3.5, 3.5, 195, 255, 165);
  });
  const rocket = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
    drawEllipse(set, 16, 16, 7.5, 6.5, 225, 42, 24);
    drawEllipse(set, 16, 16, 5.2, 4.4, 255, 148, 32);
    drawEllipse(set, 16, 16, 2.8, 2.4, 255, 248, 185);
    drawRect(set, 13, 14, 6, 4, 152, 160, 174);
  });
  const heart_orb = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
    drawEllipse(set, 13, 14, 4.5, 4.5, 242, 34, 138);
    drawEllipse(set, 19, 14, 4.5, 4.5, 242, 34, 138);
    drawEllipse(set, 16, 17, 5.2, 4.8, 255, 76, 172);
    drawEllipse(set, 16, 16, 3.0, 2.8, 255, 220, 244);
  });
  const nail_ray = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
    // Dark sky-blue ("celeste oscuro") electric lightning-ray projectile with sharp bright core
    drawEllipse(set, 16, 16, 12.5, 5.2, 6, 78, 132);
    drawEllipse(set, 16, 16, 10.0, 3.8, 12, 124, 188);
    // Jagged lightning ray zig-zag wings
    drawRect(set, 3, 14, 26, 4, 18, 148, 212);
    drawRect(set, 5, 11, 5, 2, 14, 132, 196);
    drawRect(set, 11, 9, 5, 3, 28, 174, 232);
    drawRect(set, 15, 20, 6, 3, 18, 152, 216);
    drawRect(set, 22, 11, 5, 3, 28, 174, 232);
    // Spinning nail-tip spearhead & bright incandescent core
    drawRect(set, 6, 15, 21, 2, 148, 224, 255);
    drawRect(set, 12, 15, 13, 2, 224, 248, 255);
    drawEllipse(set, 26, 16, 2.4, 2.4, 240, 252, 255);
  });
  return { fireball, plasma, baron_orb, rocket, heart_orb, nail_ray };
}

function downsampleWeaponCrisp(
  src: Uint32Array,
  sw = SRC_WEAPON_W,
  sh = SRC_WEAPON_H,
  dw = WEAPON_W,
  dh = WEAPON_H
): Uint32Array {
  const dst = new Uint32Array(dw * dh);
  for (let dy = 0; dy < dh; dy++) {
    const sy0 = Math.floor((dy * sh) / dh);
    const sy1 = Math.max(sy0 + 1, Math.floor(((dy + 1) * sh) / dh));
    for (let dx = 0; dx < dw; dx++) {
      const sx0 = Math.floor((dx * sw) / dw);
      const sx1 = Math.max(sx0 + 1, Math.floor(((dx + 1) * sw) / dw));
      const cx = (sx0 + sx1) >> 1;
      const cy = (sy0 + sy1) >> 1;
      let col = src[cy * sw + cx];
      if (col === 0) {
        for (let sy = sy0; sy < sy1 && col === 0; sy++) {
          for (let sx = sx0; sx < sx1; sx++) {
            const sample = src[sy * sw + sx];
            if (sample !== 0) {
              col = sample;
              break;
            }
          }
        }
      }
      dst[dy * dw + dx] = col;
    }
  }
  return dst;
}

function drawOrientedBox(
  set: PixelSetter,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfWidth: number,
  paint: (u: number, v: number, px: number, py: number) => [number, number, number] | null
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - halfWidth - 2));
  const maxX = Math.min(SRC_WEAPON_W - 1, Math.ceil(Math.max(x0, x1) + halfWidth + 2));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - halfWidth - 2));
  const maxY = Math.min(SRC_WEAPON_H - 1, Math.ceil(Math.max(y0, y1) + halfWidth + 2));

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const rx = px - x0;
      const ry = py - y0;
      const along = rx * ux + ry * uy;
      const perp = rx * nx + ry * ny;
      if (along < 0 || along > len || Math.abs(perp) > halfWidth) continue;
      const u = along / len;
      const v = perp / halfWidth; // -1 (top-left edge) .. +1 (bottom-right edge)
      const col = paint(u, v, px, py);
      if (col) {
        set(px, py, col[0], col[1], col[2]);
      }
    }
  }
}

function buildWeaponViewmodels(): GameAssets['weapons'] {
  const WEAPON_Y_PAD = 30;
  const createStandardWeaponSprite = (draw: (set: PixelSetter) => void): Uint32Array =>
    createCanvasSprite(SRC_WEAPON_W, SRC_WEAPON_H, (rawSet) => {
      const shiftedSet: PixelSetter = (x, y, r, g, b) => rawSet(x, y + WEAPON_Y_PAD, r, g, b);
      draw(shiftedSet);
    });

  // 0: Hacha de Bomberos Roja con Mango Largo de Madera — Long wood-grain shaft + red firefighter pickhead (no hands)
  const makeAxe = (firing: boolean) => {
    const arr = createCanvasSprite(SRC_WEAPON_W, SRC_WEAPON_H, (set) => {
      if (firing) {
        // Long wood-handled firefighter axe follow-through cleave on right foreground while 70-deg red slash cuts mid-screen
        drawOrientedBox(set, 138, 105, 88, 56, 4.5, (u, v, px, py) => {
          const halfTap = 1.0 - u * 0.25;
          if (Math.abs(v) > halfTap) return null;
          const vNorm = v / halfTap;
          const grain = Math.sin(py * 0.4 + px * 0.2) * 10 + (hash2(px, py, 71) - 0.5) * 12;
          const cyl = vNorm < -0.22 ? 1.16 : vNorm < 0.34 ? 0.94 : 0.58;
          if (u < 0.22) {
            const band = ((u * 28) | 0) % 2 === 0 ? 10 : -10;
            return [Math.max(16, (34 + band) * cyl), Math.max(16, (36 + band) * cyl), Math.max(20, (42 + band) * cyl)];
          }
          if (u >= 0.22 && u < 0.26) {
            return [Math.min(255, (206 * cyl) | 0), Math.min(255, (158 * cyl) | 0), Math.min(255, (54 * cyl) | 0)];
          }
          if (u > 0.86) return [(74 * cyl) | 0, (82 * cyl) | 0, (96 * cyl) | 0];
          // Natural hickory/ash wood shaft
          return [
            Math.max(36, Math.min(230, (148 + grain) * cyl)),
            Math.max(24, Math.min(176, (94 + grain * 0.65) * cyl)),
            Math.max(14, Math.min(110, (46 + grain * 0.35) * cyl)),
          ];
        });

        // Curved red firefighter pickhead swept down-left with honed steel edge
        drawOrientedBox(set, 96, 61, 69, 43, 11.2, (u, v, px, py) => {
          const grain = (hash2(px, py, 74) - 0.5) * 12;
          const curve = 0.44 + u * 0.56;
          if (Math.abs(v) > curve) return null;
          const edgeArc = 0.98 - Math.pow(v / Math.max(0.2, curve), 2) * 0.14;
          if (u > edgeArc) return null;
          if (v < -curve + 0.2 && u < 0.84) {
            return [238 + grain * 0.4, 72 + grain * 0.3, 66 + grain * 0.3];
          }
          if (u > edgeArc - 0.12) return [248, 232, 232];
          if (u > edgeArc - 0.25) return [192 + grain, 198 + grain, 212 + grain];
          const sheen = Math.sin(u * 5 + v * 3) * 14;
          return v < 0
            ? [Math.min(238, 198 + sheen + grain), 36, 36]
            : [118 + grain * 0.5, 22, 24];
        });
        return;
      }

      // Idle POV pose: extra-long upright ("parada") natural wood handle + red firefighter pickhead on right side
      // 1. Long perspective-tapered natural hickory wood haft from bottom-right (134, 105) up to socket (118, 13)
      drawOrientedBox(set, 134, 105, 118, 13, 4.7, (u, v, px, py) => {
        const taper = 1.0 - u * 0.32; // Wider in foreground, cleanly tapering along the long shaft into depth
        if (Math.abs(v) > taper) return null;
        const vNorm = v / taper;
        const woodGrain = Math.sin(py * 0.38 + px * 0.16 + vNorm * 3.0) * 12 + (hash2(px, py, 71) - 0.5) * 12;
        // 3/4 POV cylindrical shading: warm sunlit left cheek -> deep walnut shadow on right edge
        const cyl = vNorm < -0.26 ? 1.18 : vNorm < 0.34 ? 0.94 : 0.56;
        if (u < 0.18) {
          // Short black rubberized grip at very bottom-right
          const rib = ((u * 34) | 0) % 2 === 0 ? 11 : -9;
          return [Math.max(16, (34 + rib) * cyl), Math.max(16, (36 + rib) * cyl), Math.max(20, (42 + rib) * cyl)];
        }
        if (u >= 0.18 && u < 0.215) {
          // Brass grip bolster ring
          return [Math.min(255, (212 * cyl) | 0), Math.min(255, (164 * cyl) | 0), Math.min(255, (54 * cyl) | 0)];
        }
        if (u > 0.87 && u < 0.95) {
          // Brushed dark steel eye collar + locking rivet
          const rivet = Math.abs(vNorm) < 0.28 && u > 0.9 && u < 0.935;
          return rivet ? [228, 236, 246] : [(68 * cyl) | 0, (74 * cyl) | 0, (86 * cyl) | 0];
        }
        // Rich warm hickory/ash wood color along the long shaft
        return [
          Math.max(40, Math.min(235, (152 + woodGrain) * cyl)),
          Math.max(26, Math.min(180, (96 + woodGrain * 0.65) * cyl)),
          Math.max(14, Math.min(112, (46 + woodGrain * 0.35) * cyl)),
        ];
      });

      // 2. Top protruding wood handle tenon & red-enameled steel eye socket (118, 9..16)
      drawOrientedBox(set, 121, 16, 115, 9, 4.3, (u, v, px, py) => {
        const g = (hash2(px, py, 72) - 0.5) * 10;
        if (u > 0.72) {
          // Exposed dark-wood wedge tip protruding slightly above the red axe eye
          return [122 + g, 78 + g * 0.6, 38];
        }
        return v < 0 ? [204 + g, 38 + g * 0.3, 38 + g * 0.3] : [114 + g, 20, 22];
      });

      // 3. Iconic curved rear firefighter pick spike ("pico de bomberos") extending right (120,16 -> 137,22)
      drawOrientedBox(set, 120, 16, 137, 22, 4.2, (u, v, px, py) => {
        const g = (hash2(px, py, 75) - 0.5) * 10;
        const spikeHalf = Math.max(0.16, 0.92 - u * 0.78);
        const curveDrop = u * u * 0.28;
        if (Math.abs(v - curveDrop) > spikeHalf) return null;
        const vLocal = (v - curveDrop) / spikeHalf;
        if (u > 0.58) {
          return vLocal < -0.2 ? [232 + g * 0.3, 238 + g * 0.3, 248] : [132 + g, 140 + g, 156 + g];
        }
        return vLocal < -0.25 ? [218 + g, 46, 44] : [126 + g, 22, 24];
      });

      // 4. Foreshortened 1st-person POV red firefighter blade pointing forward-left (119,20 -> 96,18)
      drawOrientedBox(set, 119, 20, 96, 18, 14.5, (u, v, px, py) => {
        const g = (hash2(px, py, 73) - 0.5) * 12;
        const flare = 0.35 + u * 0.65;
        if (Math.abs(v) > flare) return null;
        const edgeCurve = 0.97 - Math.pow(v / Math.max(0.25, flare), 2) * 0.1 + (v > 0 ? 0.03 : 0);
        if (u > edgeCurve + 0.04) return null;

        if (v < -flare + 0.19 && u > 0.08 && u < 0.88) {
          return u > edgeCurve - 0.24 ? [226 + g * 0.4, 232 + g * 0.4, 242 + g * 0.4] : [238 + g * 0.4, 68, 62];
        }
        if (v > flare - 0.15 && u > 0.14 && u < 0.88) {
          return [92 + g * 0.5, 16, 18];
        }
        if (u > edgeCurve - 0.11) return [246 + g * 0.2, 250 + g * 0.2, 255];
        if (u > edgeCurve - 0.25) return [186 + g, 196 + g, 212 + g];
        const sheen = Math.sin(u * 5.2 + v * 2.8) * 18;
        return [
          Math.max(105, Math.min(242, 198 + sheen + g - u * 8)),
          Math.max(16, Math.min(70, 28 + sheen * 0.25 + g * 0.3)),
          Math.max(16, Math.min(70, 28 + sheen * 0.25 + g * 0.3)),
        ];
      });

      // 5. Crisp upper horn tip & lower bearded blade specular glints
      drawRect(set, 96, 4, 2, 3, 244, 248, 255);
      drawRect(set, 95, 30, 3, 4, 236, 242, 252);
      set(98, 9, 255, 255, 255);
      set(97, 10, 224, 236, 252);
    });
    addOutline(arr, SRC_WEAPON_W, SRC_WEAPON_H, 16, 12, 12);
    return downsampleWeaponCrisp(arr);
  };

  // 1: Pistola Táctica — Crisp angular slide, cutout ejection port, tritium sight, trigger guard & textured grip (no hands)
  const makePistol = (firing: boolean) => {
    const arr = createStandardWeaponSprite((set) => {
      const rec = firing ? 3 : 0;
      if (firing) {
        drawEllipse(set, 83, 13, 12, 8, 255, 162, 36);
        drawEllipse(set, 83, 13, 6, 4.5, 255, 248, 175);
      }

      // Lower polymer frame, dust-cover rail & trigger guard
      drawOrientedBox(set, 106, 48 + rec, 85, 22 + rec, 3.6, (u, v) => {
        if (v > 0.35 && u > 0.45 && u < 0.85) return [24, 28, 34]; // Under-barrel Picatinny rail shadow
        return [42, 46, 54];
      });

      // Trigger guard loop + curved steel trigger
      drawOrientedBox(set, 102, 48 + rec, 95, 40 + rec, 4.2, (u, v) => {
        if (v > 0.35 && v < 0.82 && u > 0.18 && u < 0.82) return null; // Hollow guard interior
        if (v > 0.82) return [36, 40, 48];
        return null;
      });
      drawRect(set, 98, 44 + rec, 2, 3, 152, 160, 172); // Steel trigger

      // Polymer tactical grip extending into bottom-right
      drawOrientedBox(set, 102, 47 + rec, 126, 75 + rec, 5.4, (u, v, px, py) => {
        const stipple = hash2(px, py, 81) > 0.5 ? 10 : -6;
        if (Math.abs(v) < 0.58 && u > 0.15 && u < 0.85) {
          return [46 + stipple, 50 + stipple, 58 + stipple]; // Checkered grip insert
        }
        return [28, 30, 36];
      });

      // Crisp beveled metallic slide on top (angled cleanly from (105,44) to (83,16))
      drawOrientedBox(set, 105, 44 + rec, 83, 16 + rec, 4.8, (u, v, px, py) => {
        const grain = (hash2(px, py, 82) - 0.5) * 10;
        // Cutout ejection port exposing gleaming steel barrel chamber
        if (u > 0.44 && u < 0.66 && v > -0.35 && v < 0.45) {
          return v < 0.05 ? [196, 204, 216] : [132, 140, 154];
        }
        // Rear slide serrations
        if (u > 0.08 && u < 0.3 && ((px + py) & 1) === 0 && v > -0.25) {
          return [48, 54, 64];
        }
        // Top bevel highlight -> brushed gunmetal -> dark underside shadow
        if (v < -0.52) return [178 + grain, 188 + grain, 204 + grain];
        if (v < 0.28) return [106 + grain, 114 + grain, 128 + grain];
        return [58 + grain, 64 + grain, 74 + grain];
      });

      // Hollow dark muzzle bore + glowing green tritium front sight + rear notch sight
      drawRect(set, 82, 16 + rec, 2, 2, 18, 20, 24);
      drawRect(set, 84, 15 + rec, 2, 2, 130, 255, 160);
      drawRect(set, 103, 40 + rec, 2, 2, 145, 255, 175);
    });
    addOutline(arr, SRC_WEAPON_W, SRC_WEAPON_H, 16, 12, 12);
    return downsampleWeaponCrisp(arr);
  };

  // 2: Escopeta de Combate — Long steel barrel + parallel magazine tube + ribbed wood pump + steel receiver + stock (no hands)
  const makeShotgun = (firing: boolean) => {
    const arr = createStandardWeaponSprite((set) => {
      const rec = firing ? 3 : 0;
      if (firing) {
        drawEllipse(set, 78, 10, 16, 10, 255, 138, 26);
        drawEllipse(set, 78, 10, 9, 6, 255, 240, 135);
        drawEllipse(set, 78, 10, 4, 3, 255, 255, 242);
      }

      // Solid carved walnut buttstock extending into bottom-right corner
      drawOrientedBox(set, 110, 50 + rec, 136, 75 + rec, 6.2, (_u, v, px, py) => {
        const grain = Math.sin(px * 0.4 + py * 0.7) * 14 + (hash2(px, py, 91) - 0.5) * 10;
        if (v < -0.5) return [152 + grain, 82 + grain * 0.6, 40];
        if (v < 0.35) return [116 + grain, 58 + grain * 0.6, 26];
        return [78 + grain * 0.5, 38, 18];
      });

      // Under-barrel tubular magazine (parallel & slightly below main barrel)
      drawOrientedBox(set, 104, 46 + rec, 80, 16 + rec, 2.3, (_u, v, px, py) => {
        const g = (hash2(px, py, 92) - 0.5) * 10;
        return v < 0 ? [92 + g, 100 + g, 114 + g] : [44 + g, 48 + g, 56 + g];
      });

      // Long blued-steel primary barrel extending cleanly to (76, 10)
      drawOrientedBox(set, 105, 42 + rec, 76, 10 + rec, 2.7, (u, v, px, py) => {
        const g = (hash2(px, py, 93) - 0.5) * 10;
        if (u > 0.94 && Math.abs(v) < 0.55) return [16, 18, 22]; // Dark hollow muzzle bore
        if (v < -0.42) return [176 + g, 186 + g, 202 + g]; // Top steel rib specular highlight
        if (v < 0.25) return [104 + g, 112 + g, 126 + g];
        return [48 + g, 52 + g, 62 + g];
      });
      // Barrel-to-magazine steel clamp ring & brass bead front sight
      drawRect(set, 80, 13 + rec, 3, 4, 62, 68, 78);
      set(76, 8 + rec, 240, 202, 84);

      // Ribbed walnut pump-action forend wrapped cleanly around magazine tube
      drawOrientedBox(set, 98, 38 + rec, 86, 23 + rec, 4.1, (u, v, px, py) => {
        const rib = ((u * 12) | 0) % 2 === 0 ? -18 : 14;
        const grain = (hash2(px, py, 94) - 0.5) * 10;
        if (v < -0.45) return [168 + rib + grain, 92 + rib * 0.6, 44];
        if (v < 0.35) return [134 + rib + grain, 68 + rib * 0.6, 30];
        return [88 + rib * 0.5, 42, 20];
      });

      // Machined steel receiver housing with silver ejection port & trigger guard
      drawOrientedBox(set, 114, 52 + rec, 101, 38 + rec, 5.4, (u, v, px, py) => {
        const g = (hash2(px, py, 95) - 0.5) * 8;
        if (u > 0.35 && u < 0.72 && v > -0.35 && v < 0.25) {
          return [176, 184, 196]; // Brushed steel bolt / ejection port
        }
        if (v < -0.45) return [98 + g, 106 + g, 118 + g];
        return [44 + g, 48 + g, 56 + g];
      });
      // Trigger guard & trigger under receiver
      drawRect(set, 105, 52 + rec, 6, 4, 34, 38, 44);
      drawRect(set, 107, 52 + rec, 2, 2, 148, 156, 168);
    });
    addOutline(arr, SRC_WEAPON_W, SRC_WEAPON_H, 16, 12, 12);
    return downsampleWeaponCrisp(arr);
  };

  // 3: Ametralladora Chaingun — Multi-barrel separated Gatling assembly, machined clamp rings & detailed brass ammo belt (no hands)
  const makeChaingun = (firing: boolean) => {
    const arr = createStandardWeaponSprite((set) => {
      const rec = firing ? 2 : 0;
      if (firing) {
        drawEllipse(set, 78, 12, 18, 10, 255, 185, 44);
        drawEllipse(set, 78, 12, 10, 6, 255, 252, 180);
      }

      // Dark backing core behind rotary barrels
      drawOrientedBox(set, 106, 45 + rec, 78, 12 + rec, 6.2, () => [28, 32, 38]);

      // 4 distinct individual rotary barrels separated by shadow gaps
      const offsets = [-4.2, -1.4, 1.4, 4.2];
      for (let b = 0; b < offsets.length; b++) {
        const off = offsets[b];
        const bright = firing ? (b % 2 === 0 ? 30 : -12) : b === 1 ? 22 : 0;
        drawOrientedBox(
          set,
          106 + off * 0.78,
          45 + rec - off * 0.62,
          78 + off * 0.78,
          12 + rec - off * 0.62,
          1.15,
          (_u, v) => {
            const s = (v < -0.2 ? 156 : 92) + bright;
            return [s, s + 8, s + 20];
          }
        );
      }

      // Two machined steel rotary clamp collars locking the barrels
      drawOrientedBox(set, 82, 17 + rec, 85, 20 + rec, 6.8, (_u, v) =>
        v < 0 ? [122, 130, 144] : [56, 62, 72]
      );
      drawOrientedBox(set, 96, 33 + rec, 99, 37 + rec, 7.0, (_u, v) =>
        v < 0 ? [116, 124, 138] : [52, 58, 68]
      );

      // Heavy riveted rotary drum & breech block extending into bottom-right
      drawOrientedBox(set, 104, 43 + rec, 134, 75 + rec, 9.6, (u, v, px, py) => {
        const g = (hash2(px, py, 96) - 0.5) * 10;
        if (u > 0.2 && u < 0.5 && Math.abs(v) < 0.45) {
          return ((px + py) & 1) === 0 ? [34, 38, 44] : [68, 74, 84];
        }
        if (v < -0.5) return [104 + g, 112 + g, 124 + g];
        return [48 + g, 52 + g, 60 + g];
      });

      // Individual brass cartridge belt feeding into right receiver
      for (let c = 0; c < 6; c++) {
        const cx = 113 + c * 4;
        const cy = 53 + rec + c * 2;
        drawRect(set, cx, cy - 3, 2, 5, 224, 174, 48); // Brass casing
        drawRect(set, cx, cy - 5, 2, 2, 188, 106, 44); // Copper bullet tip
        drawRect(set, cx + 2, cy - 1, 2, 2, 42, 46, 52); // Steel link
      }
    });
    addOutline(arr, SRC_WEAPON_W, SRC_WEAPON_H, 16, 12, 12);
    return downsampleWeaponCrisp(arr);
  };

  // 4: Cañón de Plasma — Crisp sci-fi titanium rails, segmented glowing cyan coils, hazard accent & stock (no hands)
  const makePlasma = (firing: boolean) => {
    const arr = createStandardWeaponSprite((set) => {
      const rec = firing ? 2 : 0;
      if (firing) {
        drawEllipse(set, 78, 13, 16, 9, 42, 204, 255);
        drawEllipse(set, 78, 13, 8, 5, 224, 252, 255);
      }

      // Dark titanium alloy main chassis & stock into bottom-right
      drawOrientedBox(set, 128, 75 + rec, 79, 13 + rec, 7.0, (u, v, px, py) => {
        const g = (hash2(px, py, 97) - 0.5) * 10;
        // Twin emitter prongs at muzzle tip
        if (u > 0.91 && Math.abs(v) < 0.36) return [18, 28, 42];
        // Segmented glowing cyan plasma containment coils along top-center spine
        if (u > 0.42 && u < 0.86 && Math.abs(v) < 0.46) {
          const rib = ((u * 18) | 0) % 2 === 0;
          if (rib) {
            return firing ? [220, 254, 255] : [76, 226, 255];
          }
          return [26, 98, 148];
        }
        // Subtle UAC amber hazard trim near battery pack
        if (u > 0.28 && u < 0.34 && v > 0.2 && v < 0.7) {
          return [224, 168, 42];
        }
        if (v < -0.55) return [106 + g, 128 + g, 168 + g];
        if (v < 0.25) return [56 + g, 70 + g, 98 + g];
        return [32 + g, 40 + g, 58 + g];
      });
    });
    addOutline(arr, SRC_WEAPON_W, SRC_WEAPON_H, 14, 16, 24);
    return downsampleWeaponCrisp(arr);
  };

  // 5: Espada de Plasma Roja — 1.5x longer crimson plasma broad-blade matching the axe's clean cleave follow-through (strictly right side sx >= 60)
  const makeRedPlasmaSword = (firing: boolean) => {
    const arr = createCanvasSprite(SRC_WEAPON_W, SRC_WEAPON_H, (set) => {
      const hx0 = firing ? 142 : 138;
      const hy0 = 107;
      const gx = firing ? 124 : 125;
      const gy = firing ? 86 : 90;
      const tipX = firing ? 68 : 84;
      const tipY = firing ? 8 : 0;

      // Dark obsidian-steel ribbed sword grip into bottom-right
      drawOrientedBox(set, hx0, hy0, gx, gy, 4.4, (u, v, px, py) => {
        const rib = ((u * 20) | 0) % 2 === 0 ? 12 : -10;
        const g = (hash2(px, py, 101) - 0.5) * 8;
        const cyl = v < -0.2 ? 1.15 : v > 0.35 ? 0.65 : 0.92;
        if (u > 0.85) return [215, 44, 52];
        return [
          Math.max(18, Math.min(115, (46 + rib + g) * cyl)),
          Math.max(18, Math.min(100, (42 + rib + g) * cyl)),
          Math.max(22, Math.min(120, (54 + rib + g) * cyl)),
        ];
      });

      // Heavy winged crimson-steel crossguard & plasma emitter core
      const guardPerpX = -(tipY - gy);
      const guardPerpY = tipX - gx;
      const guardLen = Math.max(1, Math.hypot(guardPerpX, guardPerpY));
      const ux = guardPerpX / guardLen;
      const uy = guardPerpY / guardLen;
      drawOrientedBox(set, gx - ux * 15.5, gy - uy * 15.5, gx + ux * 15.5, gy + uy * 15.5, 3.6, (u, v) => {
        if (Math.abs(u - 0.5) < 0.24) return [255, 92, 104];
        return v < 0 ? [146, 30, 38] : [64, 18, 28];
      });
      drawEllipse(set, gx, gy, 5.0, 5.0, 255, 86, 94);
      drawEllipse(set, gx, gy, 2.5, 2.5, 255, 242, 234);

      // Blazing crimson plasma broad-blade (all pixels kept strictly inside x >= 60)
      drawOrientedBox(set, gx, gy, tipX, tipY, firing ? 12.2 : 13.5, (u, v, px, py) => {
        const taper = u > 0.78 ? Math.max(0.16, 1 - (u - 0.78) * 3.5) : 0.98 - u * 0.08;
        if (Math.abs(v) > taper) return null;
        const vRatio = Math.abs(v) / taper;
        const pulse = Math.sin(u * 14 + py * 0.32) * 16 + (hash2(px, py, 102) - 0.5) * 14;
        if (vRatio < 0.36) {
          return [255, Math.min(255, 230 + pulse * 0.4), Math.min(255, 220 + pulse * 0.4)];
        }
        if (vRatio < 0.76) {
          return [255, Math.max(24, Math.min(126, 72 + pulse)), Math.max(24, Math.min(104, 62 + pulse))];
        }
        return [Math.max(150, Math.min(255, 224 + pulse)), 18, 30];
      });
    });
    addOutline(arr, SRC_WEAPON_W, SRC_WEAPON_H, 28, 8, 12);
    return downsampleWeaponCrisp(arr);
  };

  return {
    0: { idle: makeAxe(false), fire: makeAxe(true) },
    1: { idle: makePistol(false), fire: makePistol(true) },
    2: { idle: makeShotgun(false), fire: makeShotgun(true) },
    3: { idle: makeChaingun(false), fire: makeChaingun(true) },
    4: { idle: makePlasma(false), fire: makePlasma(true) },
    5: { idle: makeRedPlasmaSword(false), fire: makeRedPlasmaSword(true) },
  };
}

function buildDebugMiniAxe(): { idle: Uint32Array; fire: Uint32Array } {
  const paintPlasmaWing = (
    u: number,
    v: number,
    px: number,
    py: number,
    seed: number
  ): [number, number, number] | null => {
    const g = (hash2(px, py, seed) - 0.5) * 14;
    // Dramatic Labrys crescent flare with large sweeping upper & lower pointed plasma tips ("puntas grandes")
    const flare = 0.18 + Math.pow(u, 0.72) * 0.82;
    if (Math.abs(v) > flare) return null;
    const tipRatio = Math.min(1, Math.abs(v) / Math.max(0.2, flare));
    // Concave battle-axe arc: outer horns sweep forward past the waist to form large razor tips
    const edgeArc = 0.82 + Math.pow(tipRatio, 1.45) * 0.17;
    if (u > edgeArc + 0.03) return null;
    if (u < 0.13) return [52, 42, 118]; // Dark violet-cobalt plasma emitter base
    if (u > edgeArc - 0.16 || tipRatio > 0.82 && u > 0.52) {
      return [238, 254, 255]; // Incandescent white-blue honed plasma tips & edge
    }
    if (u > edgeArc - 0.36 || Math.abs(v) > flare - 0.17) {
      return [Math.min(255, 70 + g), Math.min(255, 226 + g), 255]; // Bright electric cyan-blue rim
    }
    const wave = Math.sin(u * 7.0 + v * 4.0) * 18;
    return [
      Math.max(12, Math.min(115, 20 + wave + g * 0.4)),
      Math.max(108, Math.min(238, 158 + wave + g)),
      255,
    ];
  };

  const makeMiniAxe = (firing: boolean) => {
    const arr = createCanvasSprite(SRC_WEAPON_W, SRC_WEAPON_H, (set) => {
      if (firing) {
        // Angled dark-purple shaft follow-through on right foreground (all blades kept inside 0..141)
        drawOrientedBox(set, 132, 105, 98, 49, 3.5, (u, v, px, py) => {
          const taper = 1.0 - u * 0.22;
          if (Math.abs(v) > taper) return null;
          const vNorm = v / taper;
          const grain = Math.sin(py * 0.45 + px * 0.25) * 8 + (hash2(px, py, 91) - 0.5) * 9;
          const cyl = vNorm < -0.22 ? 1.18 : vNorm < 0.34 ? 0.94 : 0.58;
          if (u > 0.86) return [88, 134, 212];
          return [
            Math.max(24, Math.min(130, (66 + grain) * cyl)),
            Math.max(10, Math.min(72, (22 + grain * 0.4) * cyl)),
            Math.max(38, Math.min(188, (112 + grain * 1.1) * cyl)),
          ];
        });
        // Enlarged symmetrical Labrys left & right plasma wings swept mid-swing
        drawOrientedBox(set, 104, 58, 79, 45, 15.0, (u, v, px, py) => paintPlasmaWing(u, v, px, py, 93));
        drawOrientedBox(set, 106, 60, 131, 73, 15.0, (u, v, px, py) => paintPlasmaWing(u, v, px, py, 94));
        drawEllipse(set, 105, 59, 3.4, 3.4, 175, 240, 255);
        return;
      }

      // Idle POV: Labrys mini-axe centered cleanly inside right canvas (x~78..139) so neither blade tip nor outline clips
      drawOrientedBox(set, 118, 105, 108, 26, 3.6, (u, v, px, py) => {
        const taper = 1.0 - u * 0.24;
        if (Math.abs(v) > taper) return null;
        const vNorm = v / taper;
        const grain = Math.sin(py * 0.44 + px * 0.2 + vNorm * 2.5) * 9 + (hash2(px, py, 91) - 0.5) * 10;
        const cyl = vNorm < -0.25 ? 1.2 : vNorm < 0.34 ? 0.94 : 0.56;
        if (u < 0.2) {
          const rib = ((u * 30) | 0) % 2 === 0 ? 8 : -8;
          return [Math.max(18, (34 + rib) * cyl), Math.max(12, (20 + rib) * cyl), Math.max(28, (54 + rib) * cyl)];
        }
        if (u >= 0.2 && u < 0.24) {
          return [110, 195, 255];
        }
        if (u > 0.88) {
          return [72, 118, 210];
        }
        return [
          Math.max(22, Math.min(132, (64 + grain) * cyl)),
          Math.max(10, Math.min(64, (22 + grain * 0.4) * cyl)),
          Math.max(36, Math.min(186, (110 + grain * 1.1) * cyl)),
        ];
      });

      // Left Labrys plasma wing with large sweeping horns (x~79..108, y~24..63)
      drawOrientedBox(set, 107, 44, 79, 41, 18.0, (u, v, px, py) => paintPlasmaWing(u, v, px, py, 93));

      // Symmetrical Right Labrys plasma wing with large sweeping horns (x~110..138, y~24..63 — unclipped!)
      drawOrientedBox(set, 110, 44, 138, 42, 18.0, (u, v, px, py) => paintPlasmaWing(u, v, px, py, 94));

      // Central Labrys collar & tall plasma spear tip above shaft
      drawOrientedBox(set, 109, 51, 107, 17, 3.2, (u, v) => {
        const taper = u > 0.65 ? Math.max(0.18, 1 - (u - 0.65) * 2.4) : 1.0;
        if (Math.abs(v) > taper) return null;
        if (u > 0.65) return [218, 250, 255]; // Tall sharp plasma center tip
        return v < 0 ? [84, 62, 152] : [44, 24, 88];
      });
      drawEllipse(set, 109, 43, 3.4, 4.2, 148, 228, 255);
      drawEllipse(set, 109, 43, 1.7, 2.4, 242, 254, 255);
    });
    addOutline(arr, SRC_WEAPON_W, SRC_WEAPON_H, 14, 18, 38);
    return downsampleWeaponCrisp(arr);
  };

  return { idle: makeMiniAxe(false), fire: makeMiniAxe(true) };
}

function drawOrientedBoxScaled(
  set: PixelSetter,
  maxW: number,
  maxH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfWidth: number,
  paint: (u: number, v: number, px: number, py: number) => [number, number, number] | null
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - halfWidth - 2));
  const maxX = Math.min(maxW - 1, Math.ceil(Math.max(x0, x1) + halfWidth + 2));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - halfWidth - 2));
  const maxY = Math.min(maxH - 1, Math.ceil(Math.max(y0, y1) + halfWidth + 2));

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const rx = px - x0;
      const ry = py - y0;
      const along = rx * ux + ry * uy;
      const perp = rx * nx + ry * ny;
      if (along < 0 || along > len || Math.abs(perp) > halfWidth) continue;
      const u = along / len;
      const v = perp / halfWidth;
      const col = paint(u, v, px, py);
      if (col) {
        set(px, py, col[0], col[1], col[2]);
      }
    }
  }
}

function decodeRleHand(
  rle: string,
  srcW: number,
  srcH: number
): Uint8Array {
  const out = new Uint8Array(srcW * srcH);
  const re = /(\d*)([.a-l])/g;
  let match: RegExpExecArray | null;
  let pos = 0;
  const total = srcW * srcH;
  while ((match = re.exec(rle)) !== null && pos < total) {
    const count = match[1] ? Number(match[1]) : 1;
    const token = match[2];
    const val = token === '.' ? 0 : HAND_CODES.indexOf(token) + 1;
    const end = Math.min(total, pos + count);
    if (val > 0) {
      for (let i = pos; i < end; i++) {
        out[i] = val;
      }
    }
    pos = end;
  }
  return out;
}

function buildJojoHands(): GameAssets['jojoHands'] {
  const W = JOJO_HAND_W;
  const H = JOJO_HAND_H;
  const leftDecoded = decodeRleHand(LEFT_HAND_RLE, HAND_SRC_W, HAND_SRC_H);
  const rightDecoded = decodeRleHand(RIGHT_HAND_RLE, HAND_SRC_W, HAND_SRC_H);

  const paintGlowHalo = (
    set: PixelSetter,
    cx: number,
    cy: number,
    outerR: number,
    reloading: boolean,
    firing: boolean
  ) => {
    const rOuterSq = outerR * outerR;
    const rMid = outerR * 0.58;
    const rMidSq = rMid * rMid;
    const rCore = Math.max(1.1, outerR * 0.28);
    const rCoreSq = rCore * rCore;
    const minY = Math.max(0, Math.floor(cy - outerR));
    const maxY = Math.min(H - 1, Math.ceil(cy + outerR));
    const minX = Math.max(0, Math.floor(cx - outerR));
    const maxX = Math.min(W - 1, Math.ceil(cx + outerR));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq > rOuterSq) continue;
        if (reloading) {
          if (dSq > rMidSq * 0.55) {
            set(x, y, 10, 92, 152);
          } else {
            set(x, y, 22, 146, 212);
          }
        } else if (dSq <= rCoreSq) {
          set(x, y, 186, 244, 255);
        } else if (dSq <= rMidSq) {
          set(x, y, firing ? 72 : 24, firing ? 204 : 162, firing ? 255 : 232);
        } else {
          set(x, y, 12, 118, 196);
        }
      }
    }
  };

  const makeHandPose = (
    decoded: Uint8Array,
    side: -1 | 1,
    indexTip: { x: number; y: number },
    thumbTip: { x: number; y: number },
    firing: boolean,
    reloading: boolean
  ): Uint32Array => {
    return createCanvasSprite(W, H, (set) => {
      // Base hand silhouette with crisp recoil snap on upper finger zone when firing
      for (let sy = 0; sy < HAND_SRC_H; sy++) {
        const dstY = sy + HAND_PAD_Y - (firing && sy < 28 ? (sy < 14 ? 2 : 1) : 0);
        if (dstY < 0 || dstY >= H) continue;
        for (let sx = 0; sx < HAND_SRC_W; sx++) {
          const palId = decoded[sy * HAND_SRC_W + sx];
          if (palId === 0) continue;
          const [pr, pg, pb] = HAND_PALETTE[palId - 1];
          const dstX = sx + HAND_PAD_X;
          if (firing && palId > 1) {
            set(
              dstX,
              dstY,
              Math.min(255, pr + 10),
              Math.min(255, pg + 14),
              Math.min(255, pb + 18)
            );
          } else if (reloading && palId > 1) {
            set(dstX, dstY, (pr * 0.88) | 0, (pg * 0.91) | 0, (pb * 0.96) | 0);
          } else {
            set(dstX, dstY, pr, pg, pb);
          }
        }
      }

      const ix = indexTip.x;
      const iy = indexTip.y - (firing ? 2 : 0);
      const tx = thumbTip.x;
      const ty = thumbTip.y - (firing ? 1 : 0);

      // Painted dark sky-blue ("celeste oscuro") nails + luminous aura on index & thumb tips
      paintGlowHalo(set, tx, ty, firing ? 3.2 : 2.3, reloading, firing);
      paintGlowHalo(set, ix, iy, firing ? 4.4 : 3.0, reloading, firing);

      // Subtle curled finger nail glints
      const knuckleX = side === -1 ? HAND_PAD_X + 34 : HAND_PAD_X + 12;
      const knuckleY = HAND_PAD_Y + 35;
      set(knuckleX, knuckleY, 16, 134, 208);
      set(knuckleX, knuckleY + 6, 16, 134, 208);

      // Dark sky-blue ray burst from index nail tip on firing frame
      if (firing && !reloading) {
        const inward = side === -1 ? 1 : -1;
        const endX = Math.max(1, Math.min(W - 2, ix + inward * 12));
        const endY = Math.max(1, iy - 7);
        drawOrientedBoxScaled(set, W, H, ix, iy, endX, endY, 2.0, (u, v) => {
          const zig = Math.sin(u * 14) * 0.35;
          if (Math.abs(v - zig) > 0.72) return null;
          if (Math.abs(v - zig) < 0.25) return [204, 246, 255];
          return u < 0.6 ? [24, 162, 232] : [12, 118, 196];
        });
      }
    });
  };

  return {
    leftIdle: makeHandPose(leftDecoded, -1, LEFT_INDEX_TIP, LEFT_THUMB_TIP, false, false),
    leftFire: makeHandPose(leftDecoded, -1, LEFT_INDEX_TIP, LEFT_THUMB_TIP, true, false),
    leftReload: makeHandPose(leftDecoded, -1, LEFT_INDEX_TIP, LEFT_THUMB_TIP, false, true),
    rightIdle: makeHandPose(rightDecoded, 1, RIGHT_INDEX_TIP, RIGHT_THUMB_TIP, false, false),
    rightFire: makeHandPose(rightDecoded, 1, RIGHT_INDEX_TIP, RIGHT_THUMB_TIP, true, false),
    rightReload: makeHandPose(rightDecoded, 1, RIGHT_INDEX_TIP, RIGHT_THUMB_TIP, false, true),
  };
}

function buildBannerSprites(): [Uint32Array, Uint32Array] {
  const makeFrame = (swayDir: number) => {
    const arr = createCanvasSprite(SPRITE_SIZE, SPRITE_SIZE, (set) => {
      // Dark obsidian/iron war-pike & gold spearhead
      drawRect(set, 15, 2, 2, 29, 74, 78, 88);
      drawRect(set, 15, 0, 2, 3, 232, 188, 72);
      drawRect(set, 7, 5, 18, 2, 112, 118, 132);
      drawRect(set, 6, 4, 2, 4, 224, 176, 62);
      drawRect(set, 24, 4, 2, 4, 224, 176, 62);

      // Fluttering crimson demonic army banner cloth
      for (let y = 7; y <= 28; y++) {
        const t = (y - 7) / 21;
        const sway = Math.round(Math.sin(t * 4.2 + swayDir * 1.6) * 1.4);
        const halfW = y < 22 ? 7 : Math.max(1, Math.round(((28 - y) / 6) * 7));
        for (let ox = -halfW; ox <= halfW; ox++) {
          const px = 16 + ox + sway;
          const fold = Math.sin((ox + swayDir * 0.8) * 0.85) * 28;
          const isTrim = Math.abs(ox) === halfW || y === 7 || y >= 26;
          if (isTrim) {
            set(px, y, 220, 172, 52);
          } else {
            set(px, y, Math.max(115, Math.min(248, 198 + fold)), Math.max(12, 22 + fold * 0.2), Math.max(14, 24 + fold * 0.2));
          }
        }
      }
      // Horned demonic emblem on banner center
      const emblemSway = swayDir > 0 ? 1 : 0;
      drawRect(set, 13 + emblemSway, 12, 6, 5, 24, 14, 18);
      drawRect(set, 11 + emblemSway, 10, 2, 3, 24, 14, 18);
      drawRect(set, 19 + emblemSway, 10, 2, 3, 24, 14, 18);
      set(14 + emblemSway, 14, 255, 212, 82);
      set(17 + emblemSway, 14, 255, 212, 82);
      drawRect(set, 15 + emblemSway, 17, 2, 4, 24, 14, 18);
      drawRect(set, 13 + emblemSway, 18, 6, 1, 228, 178, 56);
    });
    addOutline(arr, SPRITE_SIZE, SPRITE_SIZE, 20, 8, 10);
    return arr;
  };
  return [makeFrame(-1), makeFrame(1)];
}

function buildFaces(): GameAssets['faces'] {
  const makeFace = (mood: 'normal' | 'grin' | 'pain' | 'rage' | 'dead') =>
    createCanvasSprite(24, 24, (set) => {
      drawRect(set, 5, 2, 14, 5, 76, 52, 34);
      drawRect(set, 4, 5, 16, 16, mood === 'dead' ? 145 : 210, mood === 'dead' ? 120 : 156, mood === 'dead' ? 110 : 124);
      drawRect(set, 5, 19, 14, 3, 178, 128, 98);
      drawRect(set, 6, 8, 4, 2, 62, 42, 28);
      drawRect(set, 14, 8, 4, 2, 62, 42, 28);
      if (mood === 'dead') {
        drawRect(set, 7, 10, 3, 2, 45, 35, 35);
        drawRect(set, 14, 10, 3, 2, 45, 35, 35);
      } else if (mood === 'rage') {
        drawRect(set, 7, 10, 3, 2, 255, 225, 70);
        drawRect(set, 14, 10, 3, 2, 255, 225, 70);
      } else {
        drawRect(set, 7, 10, 3, 2, 245, 245, 245);
        drawRect(set, 14, 10, 3, 2, 245, 245, 245);
        set(8, 11, 35, 95, 185);
        set(15, 11, 35, 95, 185);
      }
      drawRect(set, 11, 11, 2, 4, 170, 118, 90);
      if (mood === 'grin') {
        drawRect(set, 8, 16, 8, 3, 245, 242, 232);
        set(7, 15, 80, 42, 34);
        set(16, 15, 80, 42, 34);
      } else if (mood === 'pain') {
        drawRect(set, 8, 15, 8, 4, 92, 18, 22);
        drawRect(set, 6, 14, 2, 4, 185, 24, 28);
      } else if (mood === 'rage') {
        drawRect(set, 7, 15, 10, 4, 52, 18, 18);
        drawRect(set, 8, 16, 8, 2, 240, 235, 225);
      } else if (mood === 'dead') {
        drawRect(set, 8, 16, 8, 2, 64, 24, 24);
        drawRect(set, 5, 12, 3, 6, 175, 20, 24);
      } else {
        drawRect(set, 9, 16, 6, 2, 115, 62, 52);
      }
    });

  return {
    normal: makeFace('normal'),
    grin: makeFace('grin'),
    pain: makeFace('pain'),
    rage: makeFace('rage'),
    dead: makeFace('dead'),
  };
}

let cachedAssets: GameAssets | null = null;

export function getGameAssets(): GameAssets {
  if (cachedAssets) return cachedAssets;
  const { walls, wallsExitActive } = buildWallTextures();
  const { awningFascia, awningRoof, awningUnder } = buildAwningTextures();
  const enemies = buildEnemySprites();
  cachedAssets = {
    walls,
    wallsExitActive,
    awningFascia,
    awningRoof,
    awningUnder,
    floors: buildFloorTextures(),
    hellFloor: buildHellFloorTexture(),
    pentagramFloor: buildPentagramFloorTexture(),
    enemies,
    succubusStates: {
      flapMid: buildSuccubusSprite('flapMid'),
      flapDown: buildSuccubusSprite('flapDown'),
      walk2: buildSuccubusSprite('walk2'),
      flapUp: buildSuccubusSprite('flapUp'),
      attackFan: enemies.succubus.attack,
      attackPincer: buildSuccubusSprite('attackPincer'),
      attackRadial: buildSuccubusSprite('attackRadial'),
      shieldPose: buildSuccubusSprite('shieldPose'),
    },
    helllordStates: {
      attackFireball: enemies.helllord.attack,
      attackClaw: buildHelllordSprite('attackClaw'),
      attackInfernal: buildHelllordSprite('attackInfernal'),
    },
    v2States: {
      flapUp: buildV2Sprite('flapUp'),
      flapDown: buildV2Sprite('flapDown'),
      attackShotgun: enemies.v2.attack,
      attackDash: buildV2Sprite('attackDash'),
      attackOrb: buildV2Sprite('attackOrb'),
    },
    pickups: buildPickups(),
    banners: buildBannerSprites(),
    projectiles: buildProjectiles(),
    weapons: buildWeaponViewmodels(),
    debugAxe: buildDebugMiniAxe(),
    jojoHands: buildJojoHands(),
    faces: buildFaces(),
  };
  return cachedAssets;
}
