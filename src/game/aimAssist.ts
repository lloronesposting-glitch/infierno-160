import { AimTargetResult, Enemy, WeaponId, WeaponSpec } from './types';

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  0: {
    id: 0,
    name: 'Hacha de Asalto',
    shortName: 'HACHA',
    key: '1',
    cooldown: 0.38,
    pellets: 1,
    spreadRad: 0,
    damage: 55,
    ammoCost: 0,
    ammoType: 'melee',
    isMelee: true,
    meleeRange: 2.75,
    isProjectile: false,
    projectileSpeed: 0,
    knockback: 4.5,
    hitstop: 0.04,
    shake: 0.34,
    muzzleColor: 0xff3034e8,
    automatic: true,
  },
  1: {
    id: 1,
    name: 'Pistola Táctica',
    shortName: 'PISTOLA',
    key: '2',
    cooldown: 0.16,
    pellets: 1,
    spreadRad: 0.015,
    damage: 24,
    ammoCost: 1,
    ammoType: 'bullets',
    isProjectile: false,
    projectileSpeed: 0,
    knockback: 1.8,
    hitstop: 0.015,
    shake: 0.18,
    muzzleColor: 0xff55ccff,
    automatic: true,
  },
  2: {
    id: 2,
    name: 'Escopeta de Combate',
    shortName: 'ESCOPETA',
    key: '3',
    cooldown: 0.42,
    pellets: 6,
    spreadRad: 0.08,
    damage: 17,
    ammoCost: 1,
    ammoType: 'shells',
    isProjectile: false,
    projectileSpeed: 0,
    knockback: 4.8,
    hitstop: 0.045,
    shake: 0.55,
    muzzleColor: 0xff33aaff,
    automatic: true,
  },
  3: {
    id: 3,
    name: 'Ametralladora Chaingun',
    shortName: 'CHAINGUN',
    key: '4',
    cooldown: 0.075,
    pellets: 1,
    spreadRad: 0.03,
    damage: 20,
    ammoCost: 1,
    ammoType: 'bullets',
    isProjectile: false,
    projectileSpeed: 0,
    knockback: 1.5,
    hitstop: 0.01,
    shake: 0.2,
    muzzleColor: 0xff44ddff,
    automatic: true,
  },
  4: {
    id: 4,
    name: 'Cañón de Plasma',
    shortName: 'PLASMA',
    key: '5',
    cooldown: 0.11,
    pellets: 1,
    spreadRad: 0.01,
    damage: 40,
    ammoCost: 1,
    ammoType: 'cells',
    isProjectile: true,
    projectileSpeed: 20,
    knockback: 3.4,
    hitstop: 0.025,
    shake: 0.28,
    muzzleColor: 0xffffe055,
    automatic: true,
  },
  5: {
    id: 5,
    name: 'Espada de Plasma Roja',
    shortName: 'ESPADA ROJA',
    key: '6',
    cooldown: 0.48,
    pellets: 1,
    spreadRad: 0,
    damage: 88,
    ammoCost: 0,
    ammoType: 'melee',
    isMelee: true,
    meleeRange: 4.15,
    isProjectile: false,
    projectileSpeed: 0,
    knockback: 4.8,
    hitstop: 0.055,
    shake: 0.34,
    muzzleColor: 0xff3038ff,
    automatic: true,
  },
};

export const JOJO_CLIP_SIZE = 5;
export const JOJO_RELOAD_SECONDS = 1.0;
export const JOJO_NAIL_DAMAGE_MULT = 5;
export const JOJO_PROJECTILE_SPEED = 26;
export const JOJO_SHOT_COOLDOWN = 0.17;

export function computeJojoNailDamage(axeDamageMult = 1): number {
  return Math.round(WEAPON_SPECS[0].damage * JOJO_NAIL_DAMAGE_MULT * Math.max(0.1, axeDamageMult));
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function isWallCell(grid: number[], width: number, height: number, gx: number, gy: number): boolean {
  if (gx < 0 || gy < 0 || gx >= width || gy >= height) return true;
  return grid[gy * width + gx] > 0;
}

export const PLAYER_HEAD_HEIGHT = 0.72;

export function getGroundElevation(
  elevations: number[] | undefined,
  width: number,
  height: number,
  x: number,
  y: number
): number {
  if (!elevations) return 0;
  const gx = Math.max(0, Math.min(width - 1, Math.floor(x)));
  const gy = Math.max(0, Math.min(height - 1, Math.floor(y)));
  return elevations[gy * width + gx] ?? 0;
}

export function getRoofTopHeight(
  ceilings: number[] | undefined,
  grid: number[],
  width: number,
  height: number,
  gx: number,
  gy: number
): number {
  if (!ceilings || gx < 0 || gy < 0 || gx >= width || gy >= height) return 0;
  const idx = gy * width + gx;
  const ceil = ceilings[idx] ?? 0;
  if (ceil <= 0) return 0;
  const inner =
    gx > 0 &&
    gx < width - 1 &&
    gy > 0 &&
    gy < height - 1 &&
    ceilings[idx - 1] > 0 &&
    ceilings[idx + 1] > 0 &&
    ceilings[idx - width] > 0 &&
    ceilings[idx + width] > 0 &&
    grid[idx - 1] === 0 &&
    grid[idx + 1] === 0 &&
    grid[idx - width] === 0 &&
    grid[idx + width] === 0;
  return ceil + (inner ? 0.68 : 0.36);
}

/**
 * Fast grid-stepped line-of-sight check (only solid walls block sight; low mountain terraces remain visible).
 */
export function hasLineOfSight(
  grid: number[],
  width: number,
  height: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return true;

  const steps = Math.ceil(dist * 6);
  const stepX = dx / steps;
  const stepY = dy / steps;

  let cx = x1;
  let cy = y1;
  for (let i = 1; i < steps; i++) {
    cx += stepX;
    cy += stepY;
    if (isWallCell(grid, width, height, Math.floor(cx), Math.floor(cy))) {
      return false;
    }
  }
  return true;
}

/**
 * Subtle magnetic auto-aim: picks the best visible enemy within a forward cone
 * and computes smooth screen-space deviation for the Aim Bar.
 */
export function findAutoAimTarget(
  playerX: number,
  playerY: number,
  playerAngle: number,
  enemies: ReadonlyArray<Enemy>,
  grid: number[],
  mapW: number,
  mapH: number,
  halfFov: number,
  maxRange = 18
): AimTargetResult | null {
  const maxCone = Math.min(halfFov * 0.85, 0.48);
  let best: AimTargetResult | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active || e.corpse || e.hp <= 0) continue;

    const dx = e.x - playerX;
    const dy = e.y - playerY;
    const distSq = dx * dx + dy * dy;
    if (distSq > maxRange * maxRange || distSq < 0.01) continue;
    const dist = Math.sqrt(distSq);

    const targetAngle = Math.atan2(dy, dx);
    const angleDiff = normalizeAngle(targetAngle - playerAngle);
    const absDiff = Math.abs(angleDiff);
    if (absDiff > maxCone) continue;

    if (!hasLineOfSight(grid, mapW, mapH, playerX, playerY, e.x, e.y)) {
      continue;
    }

    const score = absDiff * 2.4 + dist * 0.04;
    if (score < bestScore) {
      bestScore = score;
      const screenNormX = Math.max(-1, Math.min(1, Math.tan(angleDiff) / Math.tan(halfFov)));
      best = {
        enemyId: e.id,
        targetAngle,
        angleDiff,
        screenNormX,
        distance: dist,
      };
    }
  }

  return best;
}

export function stepAimDeviation(currentNormX: number, targetNormX: number | null, dt: number): number {
  const goal = targetNormX === null ? 0 : Math.max(-0.78, Math.min(0.78, targetNormX));
  const rate = targetNormX === null ? 11 : 18;
  const alpha = 1 - Math.exp(-rate * dt);
  const next = currentNormX + (goal - currentNormX) * alpha;
  return Math.abs(next) < 0.002 && goal === 0 ? 0 : next;
}

export function isPositionClear(
  cx: number,
  cy: number,
  radius: number,
  grid: number[],
  mapW: number,
  mapH: number,
  elevations?: number[],
  currentZ = 0,
  stepAllowance = 0.42,
  ceilings?: number[],
  actorHeadHeight = PLAYER_HEAD_HEIGHT
): boolean {
  const minGx = Math.floor(cx - radius);
  const maxGx = Math.floor(cx + radius);
  const minGy = Math.floor(cy - radius);
  const maxGy = Math.floor(cy + radius);
  for (let gy = minGy; gy <= maxGy; gy++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      if (isWallCell(grid, mapW, mapH, gx, gy)) {
        return false;
      }
      const idx = gy * mapW + gx;
      if (elevations) {
        const cellH = elevations[idx] ?? 0;
        if (cellH > currentZ + stepAllowance) {
          return false;
        }
      }
      if (ceilings) {
        const ceilH = ceilings[idx] ?? 0;
        if (ceilH > 0) {
          const roofTop = getRoofTopHeight(ceilings, grid, mapW, mapH, gx, gy);
          const fitsUnder = currentZ + actorHeadHeight <= ceilH + 0.04;
          const standsOnTop = currentZ + stepAllowance >= roofTop;
          if (!fitsUnder && !standsOnTop) {
            return false;
          }
        }
      }
    }
  }
  return true;
}

export function ensureFreePosition(
  x: number,
  y: number,
  radius: number,
  grid: number[],
  mapW: number,
  mapH: number,
  elevations?: number[],
  currentZ = 0,
  stepAllowance = 0.42,
  ceilings?: number[],
  actorHeadHeight = PLAYER_HEAD_HEIGHT
): { x: number; y: number } {
  if (isPositionClear(x, y, radius, grid, mapW, mapH, elevations, currentZ, stepAllowance, ceilings, actorHeadHeight)) {
    return { x, y };
  }
  for (let r = 0.25; r <= 1.75; r += 0.25) {
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      const tx = x + Math.cos(ang) * r;
      const ty = y + Math.sin(ang) * r;
      const tz = elevations ? getGroundElevation(elevations, mapW, mapH, tx, ty) : currentZ;
      if (isPositionClear(tx, ty, radius, grid, mapW, mapH, elevations, tz, stepAllowance, ceilings, actorHeadHeight)) {
        return { x: tx, y: ty };
      }
    }
  }
  return { x, y };
}

/**
 * Elevation-aware wall-sliding collision:
 * Actors can step up gentle ledges (<= stepAllowance above current z), walk under ceilings,
 * collide against horizontal roof fascia slabs, and stand solidly on roof tops.
 */
export function moveWithWallSlide(
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius: number,
  grid: number[],
  mapW: number,
  mapH: number,
  elevations?: number[],
  currentZ = 0,
  stepAllowance = 0.42,
  ceilings?: number[],
  actorHeadHeight = PLAYER_HEAD_HEIGHT
): { x: number; y: number; collided: boolean } {
  const safe = ensureFreePosition(x, y, radius, grid, mapW, mapH, elevations, currentZ, stepAllowance, ceilings, actorHeadHeight);
  const startX = safe.x;
  const startY = safe.y;
  let nextX = startX + dx;
  let nextY = startY + dy;
  let collided = false;

  const canStand = (cx: number, cy: number): boolean =>
    isPositionClear(cx, cy, radius, grid, mapW, mapH, elevations, currentZ, stepAllowance, ceilings, actorHeadHeight);

  if (!canStand(nextX, startY)) {
    nextX = startX;
    collided = true;
  }
  if (!canStand(nextX, nextY)) {
    nextY = startY;
    collided = true;
  }

  return { x: nextX, y: nextY, collided };
}

export interface UltrakillMoveInput {
  wishX: number;
  wishY: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
  lookAngle: number;
}

export interface UltrakillMoveState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  airJumpsLeft: number;
}

const FOOTPRINT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0.22, 0],
  [-0.22, 0],
  [0, 0.22],
  [0, -0.22],
];

export interface DashPhysicsModifiers {
  speedMult?: number;
  durationMult?: number;
  cooldownMult?: number;
}

/**
 * Pure Ultrakill-inspired momentum, air-strafe, coyote-time single jump, and dash step.
 */
export function stepUltrakillPhysics(
  state: UltrakillMoveState,
  input: UltrakillMoveInput,
  grid: number[],
  elevations: number[],
  mapW: number,
  mapH: number,
  dt: number,
  maxDashCharges = 1,
  ceilings?: number[],
  dashModifiers?: DashPhysicsModifiers
): { landedSpeed: number; didJump: boolean; didDash: boolean } {
  let didJump = false;
  let didDash = false;
  let landedSpeed = 0;

  if (input.jumpPressed) {
    state.jumpBufferTimer = 0.13;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  // Dash initiation (+20% speed -> 14.4, +50% distance -> 5.76 tiles over 0.40s, scaled by optional DLC dash boosters)
  const DASH_SPEED = 14.4 * (dashModifiers?.speedMult ?? 1);
  const DASH_DURATION = 0.40 * (dashModifiers?.durationMult ?? 1);
  const DASH_COOLDOWN = 1.1 * (dashModifiers?.cooldownMult ?? 1);
  const minCooldown = -DASH_COOLDOWN * Math.max(0, maxDashCharges - 1);

  state.dashCooldown = Math.max(minCooldown, state.dashCooldown - dt);

  if (input.dashPressed && state.dashCooldown <= 0) {
    const wishLen = Math.hypot(input.wishX, input.wishY);
    if (wishLen > 0.05) {
      state.dashDirX = input.wishX / wishLen;
      state.dashDirY = input.wishY / wishLen;
    } else {
      state.dashDirX = Math.cos(input.lookAngle);
      state.dashDirY = Math.sin(input.lookAngle);
    }
    const isMidDashChain = state.dashTimer > 0;
    state.dashTimer = Math.min(DASH_DURATION * 2, state.dashTimer + DASH_DURATION);
    state.dashCooldown += DASH_COOLDOWN;
    const burstSpeed = isMidDashChain ? DASH_SPEED * 1.12 : DASH_SPEED;
    state.vx = state.dashDirX * burstSpeed;
    state.vy = state.dashDirY * burstSpeed;
    state.vz = Math.max(state.vz, 0.45); // slight zero-gravity float during dash
    didDash = true;
  }

  if (state.dashTimer > 0) {
    state.dashTimer = Math.max(0, state.dashTimer - dt);
    const activeSpeed = state.dashTimer > DASH_DURATION ? DASH_SPEED * 1.12 : DASH_SPEED;
    state.vx = state.dashDirX * activeSpeed;
    state.vy = state.dashDirY * activeSpeed;
  } else {
    // Snappy Ultrakill ground & air acceleration
    const maxSpeed = 9.2;
    const accel = state.grounded ? 72 : 34;
    const friction = state.grounded ? 11.5 : 1.8;

    // Apply friction
    const speed = Math.hypot(state.vx, state.vy);
    if (speed > 0.001) {
      const drop = speed * friction * dt;
      const newSpeed = Math.max(0, speed - drop);
      const scale = newSpeed / speed;
      state.vx *= scale;
      state.vy *= scale;
    }

    // Accelerate along wish vector
    const wishLen = Math.hypot(input.wishX, input.wishY);
    if (wishLen > 0.01) {
      const wx = input.wishX / wishLen;
      const wy = input.wishY / wishLen;
      state.vx += wx * accel * dt;
      state.vy += wy * accel * dt;
      const postSpeed = Math.hypot(state.vx, state.vy);
      if (postSpeed > maxSpeed) {
        // Soft-cap ground speed while preserving high dash/air momentum decay
        const cap = state.grounded ? maxSpeed : Math.max(maxSpeed, postSpeed - 12 * dt);
        state.vx = (state.vx / postSpeed) * cap;
        state.vy = (state.vy / postSpeed) * cap;
      }
    }
  }

  // Coyote time tracking
  if (state.grounded) {
    state.coyoteTimer = 0.12;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }
  state.airJumpsLeft = 0;

  // Ground / coyote single jump only (no mid-air double jump)
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vz = 5.4;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    didJump = true;
  }

  // Variable jump height cut when Space is released early while ascending
  if (!input.jumpHeld && state.vz > 1.8) {
    state.vz *= Math.pow(0.45, dt * 14);
  }

  // Horizontal movement with elevation & 3D roof/ceiling collision
  const moved = moveWithWallSlide(
    state.x,
    state.y,
    state.vx * dt,
    state.vy * dt,
    0.26,
    grid,
    mapW,
    mapH,
    elevations,
    state.z,
    0.42,
    ceilings,
    PLAYER_HEAD_HEIGHT
  );
  if (moved.x === state.x) state.vx = 0;
  if (moved.y === state.y) state.vy = 0;
  state.x = moved.x;
  state.y = moved.y;

  // Vertical integration & ground/roof snapping + ceiling headroom clamp
  const gravity = state.dashTimer > 0 ? 4.5 : 15.8;
  state.vz -= gravity * dt;
  state.z += state.vz * dt;

  // Check highest walkable surface (terrain or roof top) and lowest ceiling overhead across footprint
  let supportH = getGroundElevation(elevations, mapW, mapH, state.x, state.y);
  let minCeiling = Infinity;

  const checkFootprintCell = (gx: number, gy: number) => {
    if (isWallCell(grid, mapW, mapH, gx, gy)) return;
    const idx = gy * mapW + gx;
    const h = elevations[idx] ?? 0;
    if (h <= state.z + 0.42 && h > supportH) {
      supportH = h;
    }
    if (ceilings) {
      const ceil = ceilings[idx] ?? 0;
      if (ceil > 0) {
        const roofTop = getRoofTopHeight(ceilings, grid, mapW, mapH, gx, gy);
        if (state.z + 0.42 >= roofTop) {
          if (roofTop > supportH) supportH = roofTop;
        } else if (state.z < roofTop - 0.12) {
          if (ceil < minCeiling) minCeiling = ceil;
        }
      }
    }
  };

  checkFootprintCell(Math.floor(state.x), Math.floor(state.y));
  for (let i = 0; i < FOOTPRINT_OFFSETS.length; i++) {
    checkFootprintCell(
      Math.floor(state.x + FOOTPRINT_OFFSETS[i][0]),
      Math.floor(state.y + FOOTPRINT_OFFSETS[i][1])
    );
  }

  if (minCeiling < Infinity && state.z + PLAYER_HEAD_HEIGHT > minCeiling) {
    state.z = Math.max(supportH, minCeiling - PLAYER_HEAD_HEIGHT);
    if (state.vz > 0) state.vz = 0;
  }

  if (state.z <= supportH) {
    if (!state.grounded && state.vz < -2.2) {
      landedSpeed = -state.vz;
    }
    state.z = supportH;
    state.vz = 0;
    state.grounded = true;
  } else if (state.z > supportH + 0.08) {
    state.grounded = false;
  }

  return { landedSpeed, didJump, didDash };
}

export function applyDamageWithArmor(
  hp: number,
  armor: number,
  incomingDamage: number,
  _superArmor = false
): { hp: number; armor: number; hpDamage: number; absorbed: number; phantomSaved: number } {
  const dmg = Math.max(0, Math.round(incomingDamage));
  if (dmg === 0) return { hp, armor, hpDamage: 0, absorbed: 0, phantomSaved: 0 };

  // Both Normal Armor and Super Armor (cap 200) use a 50/50 absorption split with zero phantom damage
  const absorbed = Math.min(armor, Math.floor(dmg * 0.5));
  const hpDamage = dmg - absorbed;
  return {
    hp: Math.max(0, hp - hpDamage),
    armor: Math.max(0, armor - absorbed),
    hpDamage,
    absorbed,
    phantomSaved: 0,
  };
}

/**
 * Pure melee slash damage calculation: dashing while slashing triggers an instant kill on normal monsters,
 * and a heavy critical cleave on final bosses so boss fights remain challenging.
 */
export function computeMeleeSlashDamage(
  baseDamage: number,
  enemyHp: number,
  isDashing: boolean,
  isBoss = false
): { damage: number; isInstakill: boolean } {
  if (isDashing && !isBoss) {
    return {
      damage: Math.max(baseDamage, enemyHp + 999, 9999),
      isInstakill: true,
    };
  }
  if (isDashing && isBoss) {
    return {
      damage: Math.round(baseDamage * 3.5),
      isInstakill: false,
    };
  }
  return { damage: baseDamage, isInstakill: false };
}

/**
 * Base axe (and secret sword) projectile block check: destroys incoming enemy projectiles without reflecting them.
 * Keeps reach tight around the player/blade so projectiles do not vanish obviously far away, while providing
 * a close safety margin right around the player so near-point-blank threats are reliably blocked.
 */
export function canBlockProjectile(
  projX: number,
  projY: number,
  playerX: number,
  playerY: number,
  playerAngle: number,
  maxReach = 2.05,
  closeMargin = 1.45
): boolean {
  const dx = projX - playerX;
  const dy = projY - playerY;
  const dist = Math.hypot(dx, dy);
  if (dist > maxReach) return false;
  if (dist <= closeMargin) return true;
  const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - playerAngle));
  return angleDiff <= 1.38;
}

/**
 * Pure projectile parry check & velocity reflection for Debug Plasma Mini-Axe:
 * returns redirected velocity & boosted damage when within strike reach.
 */
export function tryDeflectProjectile(
  projX: number,
  projY: number,
  projZ: number,
  projVx: number,
  projVy: number,
  projDamage: number,
  playerX: number,
  playerY: number,
  playerAngle: number,
  aimAngle: number,
  targetZ: number | null,
  maxReach = 3.8
): { vx: number; vy: number; vz: number; damage: number } | null {
  const dx = projX - playerX;
  const dy = projY - playerY;
  const dist = Math.hypot(dx, dy);
  if (dist > maxReach) return null;

  const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - playerAngle));
  // Deflect anything inside forward swing arc, or very close around the player
  if (angleDiff > 1.35 && dist > 1.65) return null;

  const origSpeed = Math.hypot(projVx, projVy);
  const returnSpeed = Math.max(15.0, origSpeed * 1.45);
  const vz = targetZ !== null ? ((targetZ - projZ) / Math.max(1.5, dist + 3)) * returnSpeed : 0;
  return {
    vx: Math.cos(aimAngle) * returnSpeed,
    vy: Math.sin(aimAngle) * returnSpeed,
    vz,
    damage: Math.max(projDamage * 4, 90),
  };
}

/**
 * Resolves whether the active weapon fires this frame:
 * - Debug mini-axe (0 cooldown) requires an explicit fresh click/press (holding does NOT auto-attack).
 * - Normal axe & automatic weapons can spam continuously while held, gated by weaponCooldown.
 */
export function resolveWeaponFireInput(
  automatic: boolean,
  isDebugAxe: boolean,
  hasJustPressedFire: boolean,
  hasHeldFire: boolean,
  weaponCooldown: number
): boolean {
  if (isDebugAxe) {
    return hasJustPressedFire;
  }
  const wantsFire = automatic ? hasHeldFire || hasJustPressedFire : hasJustPressedFire;
  return wantsFire && weaponCooldown <= 0;
}

export const SUCCUBUS_SHIELD_MAX_HP = 320;
export const SUCCUBUS_SHIELD_DURATION = 5.5;
export const SUCCUBUS_REGEN_FRACTION = 0.14;

/**
 * Applies damage against an enemy's active Abyssal Barrier before spilling excess into HP.
 */
export function applyDamageWithShield(
  enemy: Enemy,
  rawDamage: number
): { shieldBroken: boolean; absorbedByShield: number; hpDamage: number } {
  const dmg = Math.max(0, Math.round(rawDamage));
  if (dmg === 0) return { shieldBroken: false, absorbedByShield: 0, hpDamage: 0 };

  if (enemy.shieldHp > 0) {
    if (dmg < enemy.shieldHp) {
      enemy.shieldHp -= dmg;
      return { shieldBroken: false, absorbedByShield: dmg, hpDamage: 0 };
    }
    const absorbed = enemy.shieldHp;
    const spillover = dmg - absorbed;
    enemy.shieldHp = 0;
    enemy.shieldMaxHp = 0;
    enemy.shieldTimer = 0;
    enemy.hp = Math.max(0, enemy.hp - spillover);
    return { shieldBroken: true, absorbedByShield: absorbed, hpDamage: spillover };
  }

  enemy.hp = Math.max(0, enemy.hp - dmg);
  return { shieldBroken: false, absorbedByShield: 0, hpDamage: dmg };
}

/**
 * Advances the Succubus Abyssal Barrier state:
 * - Periodically raises a temporary barrier.
 * - If not broken before shieldTimer reaches 0, partially regenerates her HP.
 */
export function stepSuccubusShield(
  enemy: Enemy,
  dt: number
): { event: 'none' | 'activated' | 'regenerated'; healAmount: number } {
  if (enemy.kind !== 'succubus' || !enemy.active || enemy.corpse || enemy.hp <= 0) {
    return { event: 'none', healAmount: 0 };
  }

  if (enemy.shieldHp > 0) {
    enemy.shieldTimer = Math.max(0, enemy.shieldTimer - dt);
    if (enemy.shieldTimer <= 0) {
      enemy.shieldHp = 0;
      enemy.shieldMaxHp = 0;
      enemy.shieldCooldown = 10.5;
      const healAmount = Math.min(enemy.maxHp - enemy.hp, Math.round(enemy.maxHp * SUCCUBUS_REGEN_FRACTION));
      enemy.hp += healAmount;
      return { event: 'regenerated', healAmount };
    }
    return { event: 'none', healAmount: 0 };
  }

  enemy.shieldCooldown = Math.max(0, enemy.shieldCooldown - dt);
  if (enemy.shieldCooldown <= 0 && enemy.hp <= enemy.maxHp * 0.88) {
    enemy.shieldMaxHp = SUCCUBUS_SHIELD_MAX_HP;
    enemy.shieldHp = SUCCUBUS_SHIELD_MAX_HP;
    enemy.shieldTimer = SUCCUBUS_SHIELD_DURATION;
    enemy.shieldPhaseCount += 1;
    enemy.shieldCooldown = 11.5;
    return { event: 'activated', healAmount: 0 };
  }
  return { event: 'none', healAmount: 0 };
}

export type SecretCheatAction =
  | { type: 'debug' }
  | { type: 'level'; sectorIndex: number }
  | { type: 'god' }
  | { type: 'arsenal' }
  | { type: 'fly' }
  | { type: 'killall' }
  | { type: 'lusty' }
  | { type: 'v2' }
  | { type: 'secretSword' }
  | { type: 'cliche' }
  | { type: 'jojo' }
  | { type: 'list' };

export function shouldRevealListaEasterEgg(
  kind: Enemy['kind'],
  dlcMode: boolean,
  usedGameplayCheats: boolean
): boolean {
  return Boolean(!dlcMode && kind === 'v2' && !usedGameplayCheats);
}

export const SECRET_CHEAT_LIST: ReadonlyArray<{ code: string; title: string; description: string }> = [
  { code: 'nivel1 .. nivel5', title: 'Selector de Sector', description: 'Salta directamente a cualquier sector del Modo Clásico (desactivado en Cliche Survivor).' },
  { code: 'debug', title: 'Modo Debug', description: 'Dash 200% y Mini Hacha Plasma que devuelve proyectiles.' },
  { code: 'dios', title: 'Modo Dios', description: 'Invulnerabilidad total frente a todo daño.' },
  { code: 'todo', title: 'Arsenal Completo', description: 'Desbloquea todas las armas, munición y salud máxima en partida.' },
  { code: 'vuelo', title: 'Modo Creativo', description: 'Vuelo libre por todo el mapa (Espacio subir / C bajar).' },
  { code: 'killall', title: 'Aniquilación', description: 'Elimina instantáneamente a todos los enemigos del sector.' },
  { code: 'lusty', title: 'Easter Egg · Súcubo Reina', description: 'Reemplaza al Cyberdemon por la Súcubo 256×256 en el Sector 5 de Campaña (+30% poder en Normal).' },
  { code: 'v2', title: 'Jefe Extra · V2', description: 'Reemplaza únicamente al jefe del Sector 5 por V2 en Modo Clásico.' },
  { code: 'jojo', title: 'Easter Egg · Jojo Finger Guns', description: 'En la pantalla de inicio cambia de personaje: manos duales con uñas aura celeste oscuro (rayos ×5 hacha, 5 tiros + 1s recarga) y sin recoger armas.' },
  { code: 'sable', title: 'Espada de Plasma Roja', description: 'Arma secreta (6): largo alcance (4.15), +60% daño y barrido automático tipo hacha.' },
  { code: 'cliche', title: 'DLC · Cliche Survivor', description: 'Arena con pentagramas, Super Armadura R5, Hacha Plasma R10, Infierno R20 y Jefe Extra V2 en R25.' },
  { code: 'lista', title: 'Lista Secreta', description: 'Abre o cierra este catálogo oculto de códigos.' },
];

export function matchSecretCheatCode(buffer: string): SecretCheatAction | null {
  const b = buffer.toLowerCase();
  if (b.endsWith('debug')) return { type: 'debug' };
  const lvlMatch = b.match(/nivel([1-5])$/);
  if (lvlMatch) {
    return { type: 'level', sectorIndex: Number(lvlMatch[1]) - 1 };
  }
  if (b.endsWith('dios')) return { type: 'god' };
  if (b.endsWith('todo')) return { type: 'arsenal' };
  if (b.endsWith('vuelo')) return { type: 'fly' };
  if (b.endsWith('killall')) return { type: 'killall' };
  if (b.endsWith('lusty')) return { type: 'lusty' };
  if (b.endsWith('v2')) return { type: 'v2' };
  if (b.endsWith('jojo')) return { type: 'jojo' };
  if (b.endsWith('sable')) return { type: 'secretSword' };
  if (b.endsWith('cliche')) return { type: 'cliche' };
  if (b.endsWith('lista')) return { type: 'list' };
  return null;
}

export const MAX_ACTIVE_WORLD_DIST = 15;
export const MAX_ENEMY_PROJECTILES = 10;
export const HIVE_THINK_BUDGET_PER_FRAME = 2;
export const MAX_ATTACK_TOKENS = 2;

export interface SharedHiveStepResult {
  nextCursor: number;
  nearCount: number;
  evaluatedCount: number;
  activeAttackers: number;
  telegraphedKind: Enemy['kind'] | null;
}

/**
 * Single Shared Socialist CPU AI Brain:
 * 1) Sleeps/ignores any normal enemy outside MAX_ACTIVE_WORLD_DIST ("nothing exists far away").
 * 2) Enforces a strict O(1) per-frame thinking budget (HIVE_THINK_BUDGET_PER_FRAME) shared
 *    round-robin across all nearby enemies via `hiveCursor`, caching steer vectors & sight.
 * 3) Shares global projectile & attack-token quotas across the whole horde so swarms never
 *    spike CPU or flood projectiles.
 */
export function stepSharedHiveBrain(
  enemies: Enemy[],
  playerX: number,
  playerY: number,
  playerZ: number,
  grid: number[],
  mapW: number,
  mapH: number,
  hiveCursor: number,
  activeEnemyProjectiles: number,
  maxAttackTokens = MAX_ATTACK_TOKENS
): SharedHiveStepResult {
  const len = enemies.length;
  if (len === 0) {
    return { nextCursor: 0, nearCount: 0, evaluatedCount: 0, activeAttackers: 0, telegraphedKind: null };
  }

  let activeAttackers = 0;
  let nearCount = 0;
  const normalSleepDistSq = MAX_ACTIVE_WORLD_DIST * MAX_ACTIVE_WORLD_DIST;
  const bossSleepDistSq = 36 * 36;

  for (let i = 0; i < len; i++) {
    const e = enemies[i];
    if (!e.active || e.corpse || e.state === 'ko') continue;

    const dx = playerX - e.x;
    const dy = playerY - e.y;
    const distSq = dx * dx + dy * dy;
    const sleepSq =
      e.kind === 'cyberdemon' || e.kind === 'succubus' || e.kind === 'helllord' || e.kind === 'v2'
        ? bossSleepDistSq
        : normalSleepDistSq;
    if (distSq > sleepSq) {
      e.steerX = 0;
      e.steerY = 0;
      e.cachedSight = false;
      e.hasAttackToken = false;
      if (e.state === 'windup' || e.state === 'recover') {
        e.state = 'chase';
        e.stateTimer = 0;
      }
      continue;
    }

    nearCount++;
    if (e.hasAttackToken) activeAttackers++;
  }

  let cursor = ((hiveCursor % len) + len) % len;
  let scanned = 0;
  let evaluatedCount = 0;
  let telegraphedKind: Enemy['kind'] | null = null;
  const canFireRanged = activeEnemyProjectiles < MAX_ENEMY_PROJECTILES;

  while (scanned < len && evaluatedCount < HIVE_THINK_BUDGET_PER_FRAME) {
    const e = enemies[cursor];
    cursor = (cursor + 1) % len;
    scanned++;

    if (!e.active || e.corpse || e.state !== 'chase') continue;

    const dx = playerX - e.x;
    const dy = playerY - e.y;
    const distSq = dx * dx + dy * dy;
    const isBoss = e.kind === 'cyberdemon' || e.kind === 'succubus' || e.kind === 'helllord' || e.kind === 'v2';
    const sleepSq = isBoss ? bossSleepDistSq : normalSleepDistSq;
    if (distSq > sleepSq) continue;

    evaluatedCount++;

    const aggroRange = isBoss ? 36.0 : e.hp < e.maxHp ? 14.5 : 9.2;
    const inAggro = distSq <= aggroRange * aggroRange;
    const dist = Math.sqrt(distSq);
    const nx = dist > 0.001 ? dx / dist : 1;
    const ny = dist > 0.001 ? dy / dist : 0;

    const hasSight = inAggro && hasLineOfSight(grid, mapW, mapH, e.x, e.y, playerX, playerY);
    e.cachedSight = hasSight;

    if (hasSight) {
      if (isBoss) {
        const enraged = e.hp <= e.maxHp * 0.5;
        const bossSpd =
          e.kind === 'v2'
            ? e.speed * (enraged ? 1.24 : 1.0)
            : e.kind === 'helllord'
            ? e.speed * (enraged ? 1.28 : 1.05)
            : e.speed * (enraged ? 1.25 : 1.0);
        const sx = -ny * e.strafeDir;
        const sy = nx * e.strafeDir;
        const desired =
          e.kind === 'v2'
            ? dist > 9.5
              ? 0.95
              : dist < 6.0
              ? -0.68
              : 0.05
            : e.kind === 'helllord'
            ? dist > 6.5
              ? 1.02
              : dist < 2.2
              ? -0.15
              : 0.58
            : dist > 7.5
            ? 0.96
            : dist < 3.2
            ? -0.25
            : 0.35;
        const strafeW =
          e.kind === 'v2'
            ? dist > 12.0
              ? 0.35
              : 0.96
            : e.kind === 'helllord'
            ? 0.68
            : e.kind === 'succubus'
            ? 0.62
            : dist > 9.5
            ? 0.16
            : 0.45;
        e.steerX = (nx * desired + sx * strafeW) * bossSpd;
        e.steerY = (ny * desired + sy * strafeW) * bossSpd;
        const meleeTriggerDist = e.kind === 'helllord' ? 3.25 : e.kind === 'v2' ? 2.65 : 2.65;
        if (e.attackCooldown <= 0 && (dist < meleeTriggerDist || canFireRanged)) {
          if (e.kind === 'v2') {
            e.attackPattern = dist < meleeTriggerDist ? 1 : (e.attackPattern + 1) % 3;
          } else if (e.kind === 'helllord') {
            // Close range forces violent claw scratch (pattern 1); mid/long alternates fireball volley (0) & infernal storm (2)
            e.attackPattern = dist < meleeTriggerDist ? 1 : e.attackPattern === 0 ? 2 : 0;
          } else if (e.kind === 'succubus') {
            e.attackPattern = (e.attackPattern + 1) % 3;
          }
          e.state = 'windup';
          e.stateTimer =
            e.kind === 'v2'
              ? e.attackPattern === 1
                ? enraged
                  ? 0.42
                  : 0.50
                : enraged
                ? 0.46
                : 0.55
              : e.kind === 'helllord'
              ? e.attackPattern === 1
                ? enraged
                  ? 0.24
                  : 0.28
                : enraged
                ? 0.32
                : 0.38
              : e.kind === 'succubus'
              ? enraged
                ? 0.34
                : 0.42
              : enraged
              ? 0.36
              : 0.44;
          e.hasAttackToken = true;
          activeAttackers++;
          telegraphedKind = e.kind;
        }
      } else if (e.kind === 'pinky') {
        const approach = dist > 1.15 ? 1.0 : dist < 0.9 ? -0.6 : 0;
        e.steerX = nx * approach * e.speed;
        e.steerY = ny * approach * e.speed;
        if (
          dist < 1.45 &&
          Math.abs(e.z - playerZ) < 0.7 &&
          e.attackCooldown <= 0 &&
          activeAttackers < maxAttackTokens
        ) {
          e.state = 'windup';
          e.stateTimer = 0.25;
          e.hasAttackToken = true;
          activeAttackers++;
          telegraphedKind = 'pinky';
        }
      } else if (e.kind === 'imp') {
        const desired = dist < 3.6 ? -0.6 : dist > 6.5 ? 0.85 : 0.15;
        const sx = -ny * e.strafeDir;
        const sy = nx * e.strafeDir;
        e.steerX = (nx * desired + sx * 0.85) * e.speed;
        e.steerY = (ny * desired + sy * 0.85) * e.speed;
        if (canFireRanged && dist < 12.0 && e.attackCooldown <= 0 && activeAttackers < maxAttackTokens) {
          e.state = 'windup';
          e.stateTimer = 0.36;
          e.hasAttackToken = true;
          activeAttackers++;
          telegraphedKind = 'imp';
        }
      } else if (e.kind === 'trooper') {
        const desired = dist > 5.0 ? 0.8 : 0.25;
        const sx = -ny * e.strafeDir;
        const sy = nx * e.strafeDir;
        e.steerX = (nx * desired + sx * 0.65) * e.speed;
        e.steerY = (ny * desired + sy * 0.65) * e.speed;
        if (canFireRanged && dist < 11.0 && e.attackCooldown <= 0 && activeAttackers < maxAttackTokens) {
          e.state = 'windup';
          e.stateTimer = 0.28;
          e.hasAttackToken = true;
          activeAttackers++;
          telegraphedKind = 'trooper';
        }
      } else {
        const desired = dist > 4.2 ? 0.75 : 0.1;
        e.steerX = nx * desired * e.speed;
        e.steerY = ny * desired * e.speed;
        if (canFireRanged && dist < 12.5 && e.attackCooldown <= 0 && activeAttackers < maxAttackTokens) {
          e.state = 'windup';
          e.stateTimer = 0.48;
          e.hasAttackToken = true;
          activeAttackers++;
          telegraphedKind = 'baron';
        }
      }
    } else if (isBoss || distSq < normalSleepDistSq) {
      const creep = isBoss ? 0.75 : 0.28;
      e.steerX = (isBoss ? nx * 0.55 - ny * e.strafeDir * 0.55 : -ny * e.strafeDir) * e.speed * creep;
      e.steerY = (isBoss ? ny * 0.55 + nx * e.strafeDir * 0.55 : nx * e.strafeDir) * e.speed * creep;
    } else {
      e.steerX = 0;
      e.steerY = 0;
    }
  }

  return {
    nextCursor: cursor,
    nearCount,
    evaluatedCount,
    activeAttackers,
    telegraphedKind,
  };
}

export function computePredictiveAimAngle(
  shooterX: number,
  shooterY: number,
  targetX: number,
  targetY: number,
  targetVx: number,
  targetVy: number,
  projSpeed: number,
  leadFactor = 0.88,
  maxLeadTime = 0.65
): number {
  const safeSpd = Math.max(1, projSpeed);
  let dx = targetX - shooterX;
  let dy = targetY - shooterY;
  let dist = Math.hypot(dx, dy);
  let t = Math.min(maxLeadTime, dist / safeSpd);
  let predX = targetX + targetVx * t * leadFactor;
  let predY = targetY + targetVy * t * leadFactor;

  // Second pass refines time-of-flight to the intercepted position
  dx = predX - shooterX;
  dy = predY - shooterY;
  dist = Math.hypot(dx, dy);
  t = Math.min(maxLeadTime, dist / safeSpd);
  predX = targetX + targetVx * t * leadFactor;
  predY = targetY + targetVy * t * leadFactor;

  return Math.atan2(predY - shooterY, predX - shooterX);
}

export function computeV2TeleportSpot(
  v2X: number,
  v2Y: number,
  playerX: number,
  playerY: number,
  strafeDir: number,
  grid: number[],
  mapW: number,
  mapH: number,
  elevations: number[] | undefined,
  radius = 0.64
): { x: number; y: number; z: number } | null {
  const pvx = v2X - playerX;
  const pvy = v2Y - playerY;
  const pvDist = Math.max(0.01, Math.hypot(pvx, pvy));
  const ux = pvx / pvDist;
  const uy = pvy / pvDist;
  // Perpendicular left/right axis relative to player-V2 sightline
  const tx = -uy;
  const ty = ux;
  const dir = strafeDir >= 0 ? 1 : -1;

  // Keep V2 at medium-long combat distance (never point-blank, never behind the player)
  const targetPlayerDist = Math.max(6.4, Math.min(10.5, pvDist));
  const lateralOffsets = [dir * 4.4, dir * 3.5, -dir * 4.4, -dir * 3.5, dir * 2.8, -dir * 2.8];

  for (let i = 0; i < lateralOffsets.length; i++) {
    const lat = lateralOffsets[i];
    const rawX = playerX + ux * targetPlayerDist + tx * lat;
    const rawY = playerY + uy * targetPlayerDist + ty * lat;
    const rdx = rawX - playerX;
    const rdy = rawY - playerY;
    const rLen = Math.max(0.01, Math.hypot(rdx, rdy));
    const cx = playerX + (rdx / rLen) * targetPlayerDist;
    const cy = playerY + (rdy / rLen) * targetPlayerDist;

    const gx = Math.floor(cx);
    const gy = Math.floor(cy);
    if (isWallCell(grid, mapW, mapH, gx, gy)) continue;

    const groundZ = getGroundElevation(elevations, mapW, mapH, cx, cy);
    const free = ensureFreePosition(cx, cy, radius, grid, mapW, mapH, elevations, groundZ, 0.42);
    const fgx = Math.floor(free.x);
    const fgy = Math.floor(free.y);
    if (isWallCell(grid, mapW, mapH, fgx, fgy)) continue;

    const shiftDist = Math.hypot(free.x - v2X, free.y - v2Y);
    if (shiftDist < 1.8 || shiftDist > 5.4) continue;

    const fdx = free.x - playerX;
    const fdy = free.y - playerY;
    const newPlayerDist = Math.hypot(fdx, fdy);
    if (newPlayerDist < 5.6) continue;

    // Never teleport behind the player's side of the arena relative to V2's current bearing
    const forwardDot = (fdx * ux + fdy * uy) / Math.max(0.01, newPlayerDist);
    if (forwardDot < 0.45) continue;

    if (!hasLineOfSight(grid, mapW, mapH, free.x, free.y, playerX, playerY)) continue;

    const fz = getGroundElevation(elevations, mapW, mapH, free.x, free.y);
    return { x: free.x, y: free.y, z: fz };
  }
  return null;
}

