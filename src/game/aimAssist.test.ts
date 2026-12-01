import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamageWithArmor,
  applyDamageWithShield,
  canBlockProjectile,
  computeMeleeSlashDamage,
  computePredictiveAimAngle,
  computeV2TeleportSpot,
  ensureFreePosition,
  findAutoAimTarget,
  getGroundElevation,
  getRoofTopHeight,
  hasLineOfSight,
  HIVE_THINK_BUDGET_PER_FRAME,
  isPositionClear,
  JOJO_CLIP_SIZE,
  JOJO_NAIL_DAMAGE_MULT,
  JOJO_RELOAD_SECONDS,
  computeJojoNailDamage,
  matchSecretCheatCode,
  MAX_ACTIVE_WORLD_DIST,
  MAX_ENEMY_PROJECTILES,
  moveWithWallSlide,
  PLAYER_HEAD_HEIGHT,
  resolveWeaponFireInput,
  SECRET_CHEAT_LIST,
  shouldRevealListaEasterEgg,
  stepAimDeviation,
  stepSharedHiveBrain,
  stepSuccubusShield,
  stepUltrakillPhysics,
  SUCCUBUS_SHIELD_MAX_HP,
  tryDeflectProjectile,
  UltrakillMoveState,
  WEAPON_SPECS,
} from './aimAssist';
import {
  addUncappedAmmo,
  applyAllBoostersToModifiers,
  applyBoosterToModifiers,
  buildClicheWave,
  CLICHE_PENTAGRAMS,
  collectBoosterAmmoGain,
  createDefaultDlcModifiers,
  CYBERDEMON_MAX_HP,
  DASH_IFRAME_DURATION,
  DASH_IFRAME_GUARD_COOLDOWN,
  extractBossHudList,
  generateBoosterChoices,
  getBossDamageMultiplier,
  getBossMaxHp,
  getClicheBoosterChoiceCount,
  CLICHE_MAX_ROUND,
  getClicheBossCooldownMultiplier,
  getClicheBossDamageMultiplier,
  HELLLORD_MAX_HP,
  isClicheBoosterRound,
  isClicheBossRound,
  isClicheFinalRound,
  isClicheHellRound,
  RARITY_META,
  shouldUnlockDebugOnBossKill,
  shouldUnlockPlasmaAxeOnRoundClear,
  shouldUnlockSuperArmor,
  SUCCUBUS_MAX_HP,
  V2_MAX_HP,
} from './dlcChicle';
import { HELL_ARENA_SECTOR, SECTORS } from './maps';
import { Enemy, EnemyKind, HALF_FOV } from './types';

function makeEnemy(partial: Partial<Enemy> & { id: number; x: number; y: number }): Enemy {
  return {
    active: true,
    kind: 'trooper',
    z: 0,
    vx: 0,
    vy: 0,
    hp: 60,
    maxHp: 60,
    speed: 3,
    radius: 0.32,
    state: 'chase',
    stateTimer: 0,
    hitFlashTimer: 0,
    animPhase: 0,
    strafeDir: 1,
    attackCooldown: 1,
    hasAttackToken: false,
    koTimer: 0,
    corpse: false,
    steerX: 0,
    steerY: 0,
    cachedSight: false,
    shieldHp: 0,
    shieldMaxHp: 0,
    shieldTimer: 0,
    shieldCooldown: 0,
    shieldPhaseCount: 0,
    attackPattern: 0,
    ...partial,
  };
}

test('auto-aim locks onto off-center visible enemy inside cone and computes screen deviation', () => {
  const grid = [
    1, 1, 1, 1, 1, 1, 1, 1,
    1, 0, 0, 0, 0, 0, 0, 1,
    1, 0, 0, 0, 0, 0, 0, 1,
    1, 0, 0, 0, 0, 0, 0, 1,
    1, 0, 0, 0, 0, 0, 0, 1,
    1, 1, 1, 1, 1, 1, 1, 1,
  ];
  const enemy = makeEnemy({ id: 1, x: 5.5, y: 3.1 });
  const target = findAutoAimTarget(1.5, 2.5, 0, [enemy], grid, 8, 6, HALF_FOV);
  assert.ok(target !== null, 'Expected enemy inside cone to be locked');
  assert.equal(target.enemyId, 1);
  assert.ok(target.screenNormX > 0.1 && target.screenNormX < 0.8);
});

test('auto-aim does not lock onto enemies occluded by a solid wall', () => {
  const grid = [
    1, 1, 1, 1, 1, 1, 1, 1,
    1, 0, 0, 1, 0, 0, 0, 1,
    1, 0, 0, 1, 0, 0, 0, 1,
    1, 0, 0, 1, 0, 0, 0, 1,
    1, 1, 1, 1, 1, 1, 1, 1,
  ];
  const occluded = makeEnemy({ id: 2, x: 5.5, y: 2.5 });
  assert.equal(hasLineOfSight(grid, 8, 5, 1.5, 2.5, 5.5, 2.5), false);
  const target = findAutoAimTarget(1.5, 2.5, 0, [occluded], grid, 8, 5, HALF_FOV);
  assert.equal(target, null);
});

test('stepAimDeviation smoothly glides toward target offset and returns to zero when unlocked', () => {
  let dev = 0;
  for (let i = 0; i < 10; i++) {
    dev = stepAimDeviation(dev, 0.45, 0.016);
  }
  assert.ok(dev > 0.25 && dev <= 0.45);
  for (let i = 0; i < 40; i++) {
    dev = stepAimDeviation(dev, null, 0.016);
  }
  assert.equal(dev, 0);
});

test('moveWithWallSlide blocks high cliff ledge until player jumps above stepAllowance', () => {
  const grid = [
    1, 1, 1, 1, 1,
    1, 0, 0, 0, 1,
    1, 0, 0, 0, 1,
    1, 1, 1, 1, 1,
  ];
  // Column 3 is a 0.8-high mountain cliff ledge
  const elevations = [
    0, 0, 0, 0, 0,
    0, 0, 0, 0.8, 0,
    0, 0, 0, 0.8, 0,
    0, 0, 0, 0, 0,
  ];
  // On ground (z=0), blocked by 0.8 ledge
  const groundTry = moveWithWallSlide(2.5, 1.5, 0.6, 0, 0.25, grid, 5, 4, elevations, 0, 0.42);
  assert.equal(groundTry.collided, true);
  assert.equal(groundTry.x, 2.5);

  // Mid-jump (z=0.55), player clears the 0.8 ledge cleanly!
  const jumpTry = moveWithWallSlide(2.5, 1.5, 0.6, 0, 0.25, grid, 5, 4, elevations, 0.55, 0.42);
  assert.equal(jumpTry.collided, false);
  assert.ok(jumpTry.x > 2.8);
});

test('Ultrakill jump, air-jump, and buffed +50% range / +20% speed dash propel player cleanly', () => {
  const grid = [
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
    1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
  ];
  const elev = new Array(48).fill(0);
  const state: UltrakillMoveState = {
    x: 1.5,
    y: 1.5,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: 0.12,
    jumpBufferTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 1,
    dashDirY: 0,
    airJumpsLeft: 1,
  };

  const j1 = stepUltrakillPhysics(
    state,
    { wishX: 1, wishY: 0, jumpPressed: true, jumpHeld: true, dashPressed: true, lookAngle: 0 },
    grid,
    elev,
    12,
    4,
    0.016
  );
  assert.equal(j1.didJump, true);
  assert.equal(j1.didDash, true);
  // +20% dash speed (14.4), 0.40s duration, 1.1s cooldown
  assert.ok(state.z > 0 && Math.abs(state.vx - 14.4) < 0.05);
  assert.ok(state.dashTimer > 0.35 && state.dashTimer <= 0.40);
  assert.ok(state.dashCooldown >= 1.0);

  // Step through full 0.40s dash duration and confirm +50% distance (~5.76 tiles)
  for (let i = 0; i < 26; i++) {
    stepUltrakillPhysics(
      state,
      { wishX: 0, wishY: 0, jumpPressed: false, jumpHeld: false, dashPressed: false, lookAngle: 0 },
      grid,
      elev,
      12,
      4,
      0.016
    );
  }
  assert.ok(state.x - 1.5 > 5.4, `Expected +50% dash distance > 5.4, got ${(state.x - 1.5).toFixed(2)}`);

  // Mid-air double jump is completely removed: pressing jump mid-air must NOT jump
  state.vz = -1.0;
  state.grounded = false;
  state.coyoteTimer = 0;
  state.airJumpsLeft = 0;
  const j2 = stepUltrakillPhysics(
    state,
    { wishX: 0, wishY: 0, jumpPressed: true, jumpHeld: true, dashPressed: false, lookAngle: 0 },
    grid,
    elev,
    12,
    4,
    0.016
  );
  assert.equal(j2.didJump, false);
  assert.equal(state.airJumpsLeft, 0);
});

test('armor absorbs 50% of incoming damage until depleted', () => {
  const res1 = applyDamageWithArmor(100, 40, 30);
  assert.equal(res1.armor, 25);
  assert.equal(res1.hp, 85);

  const res2 = applyDamageWithArmor(50, 5, 30);
  assert.equal(res2.armor, 0);
  assert.equal(res2.hp, 25);
});

test('Alpine passes keep start clear, Arena 3 spawns Cyberdemon boss, and dash+axe crits boss without 1-shot instakill', () => {
  const melee = WEAPON_SPECS[0];
  assert.equal(melee.shortName, 'HACHA');
  assert.equal(melee.isMelee, true);
  assert.equal(melee.automatic, true);
  assert.ok(melee.cooldown >= 0.3);
  assert.equal(melee.ammoCost, 0);
  assert.ok((melee.meleeRange ?? 0) >= 2.0);

  const normalSlash = computeMeleeSlashDamage(melee.damage, 230, false);
  assert.equal(normalSlash.isInstakill, false);
  assert.equal(normalSlash.damage, melee.damage);

  const dashSlash = computeMeleeSlashDamage(melee.damage, 230, true);
  assert.equal(dashSlash.isInstakill, true);
  assert.ok(dashSlash.damage >= 230);

  const bossDashSlash = computeMeleeSlashDamage(melee.damage, 2600, true, true);
  assert.equal(bossDashSlash.isInstakill, false);
  assert.ok(bossDashSlash.damage > melee.damage && bossDashSlash.damage < 2600);

  assert.equal(SECTORS.length, 5);

  const enemyRadii: Record<EnemyKind, number> = {
    trooper: 0.32,
    imp: 0.34,
    pinky: 0.38,
    baron: 0.44,
    cyberdemon: 0.68,
    succubus: 0.62,
    helllord: 0.72,
    v2: 0.64,
  };

  for (const sector of SECTORS) {
    assert.equal(sector.grid.length, sector.width * sector.height);
    assert.equal(sector.elevations.length, sector.width * sector.height);
    assert.equal(sector.ceilings.length, sector.width * sector.height);
    assert.ok(sector.width >= 34 && sector.height >= 34, `Sector ${sector.id} must be wide Doom-style (${sector.width}x${sector.height})`);
    assert.ok((sector.banners?.length ?? 0) >= 6, `Sector ${sector.id} must place red demonic army banners`);

    const sx = Math.floor(sector.playerStart.x);
    const sy = Math.floor(sector.playerStart.y);
    assert.equal(sector.grid[sy * sector.width + sx], 0, 'Spawn must be walkable');

    // Every single enemy in every sector must be 100% free of walls & impassable ledges
    for (const e of sector.enemies) {
      const ez = getGroundElevation(sector.elevations, sector.width, sector.height, e.x, e.y);
      const rad = enemyRadii[e.kind];
      assert.equal(
        isPositionClear(e.x, e.y, rad, sector.grid, sector.width, sector.height, sector.elevations, ez, 0.42),
        true,
        `Sector ${sector.id} enemy ${e.kind} at (${e.x}, ${e.y}) overlaps a wall or steep ledge`
      );
    }

    if (sector.id < 5) {
      for (const e of sector.enemies) {
        const d = Math.hypot(e.x - sector.playerStart.x, e.y - sector.playerStart.y);
        assert.ok(d >= 10.0, `Sector ${sector.id} enemy at (${e.x},${e.y}) too close to spawn (${d.toFixed(1)})`);
        assert.equal(
          hasLineOfSight(sector.grid, sector.width, sector.height, sector.playerStart.x, sector.playerStart.y, e.x, e.y),
          false,
          `Sector ${sector.id} enemy at (${e.x},${e.y}) should not have line of sight from spawn`
        );
      }
      const ex = Math.floor(sector.exitPos.x);
      const ey = Math.floor(sector.exitPos.y);
      assert.ok(sector.elevations[ey * sector.width + ex] > sector.elevations[sy * sector.width + sx]);
    } else {
      // Sector 5 is the pillar-free 1v1 Cyberdemon Colosseum & locked exit
      assert.equal(sector.exitRequiresBoss, true);
      assert.equal(sector.enemies.length, 1, 'Sector 5 Arena must contain only the Cyberdemon boss');
      assert.equal(sector.enemies[0].kind, 'cyberdemon');
      const bossDist = Math.hypot(
        sector.enemies[0].x - sector.playerStart.x,
        sector.enemies[0].y - sector.playerStart.y
      );
      assert.ok(bossDist >= 11.0, 'Cyberdemon spawns across the arena from player entry');
      for (let y = 1; y < sector.height - 1; y++) {
        for (let x = 1; x < sector.width - 1; x++) {
          assert.equal(sector.grid[y * sector.width + x], 0, `Arena interior (${x},${y}) must be pillar-free`);
        }
      }
    }
  }
});

test('Debug mode grants 200% dash (2 consecutive dashes) and mini-axe deflects incoming projectiles', () => {
  const grid = [
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
    1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
  ];
  const elev = new Array(64).fill(0);
  const state: UltrakillMoveState = {
    x: 1.5,
    y: 1.5,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: 0.12,
    jumpBufferTimer: 0,
    dashTimer: 0,
    dashCooldown: -1.1, // Full 200% charge
    dashDirX: 1,
    dashDirY: 0,
    airJumpsLeft: 1,
  };

  // Dash #1 consumes 100% (1.1s), leaving 100% still ready
  const d1 = stepUltrakillPhysics(
    state,
    { wishX: 1, wishY: 0, jumpPressed: false, jumpHeld: false, dashPressed: true, lookAngle: 0 },
    grid,
    elev,
    16,
    4,
    0.016,
    2
  );
  assert.equal(d1.didDash, true);
  assert.ok(state.dashCooldown <= 0.05, `Expected <= 0.05 cooldown after 1st dash from 200%, got ${state.dashCooldown}`);

  // Step 3 frames (~48ms) so player is still mid-dash (dashTimer > 0.3s)
  for (let i = 0; i < 3; i++) {
    stepUltrakillPhysics(
      state,
      { wishX: 0, wishY: 0, jumpPressed: false, jumpHeld: false, dashPressed: false, lookAngle: 0 },
      grid,
      elev,
      16,
      4,
      0.016,
      2
    );
  }
  assert.ok(state.dashTimer > 0.25, 'Player must still be mid-dash before chaining');

  // Dash #2 chains immediately IN THE MIDDLE OF DASH #1 when 200% was available!
  const d2 = stepUltrakillPhysics(
    state,
    { wishX: 1, wishY: 0, jumpPressed: false, jumpHeld: false, dashPressed: true, lookAngle: 0 },
    grid,
    elev,
    16,
    4,
    0.016,
    2
  );
  assert.equal(d2.didDash, true, 'Pressing dash mid-dash at 200% must chain double dash immediately');
  assert.ok(state.dashTimer > 0.65, `Expected chained double-dash timer > 0.65s, got ${state.dashTimer}`);
  assert.ok(state.vx > 15.5, `Expected double-dash burst speed > 15.5, got ${state.vx}`);

  // ensureFreePosition pushes an overlapping spawn safely out of a wall tile
  const unstuck = ensureFreePosition(1.1, 1.5, 0.38, grid, 16, 4);
  assert.equal(isPositionClear(unstuck.x, unstuck.y, 0.38, grid, 16, 4), true);

  // Full recharge clamps cleanly at -1.1 (200%)
  for (let i = 0; i < 200; i++) {
    stepUltrakillPhysics(
      state,
      { wishX: 0, wishY: 0, jumpPressed: false, jumpHeld: false, dashPressed: false, lookAngle: 0 },
      grid,
      elev,
      16,
      4,
      0.016,
      2
    );
  }
  assert.ok(Math.abs(state.dashCooldown - -1.1) < 0.001, `Expected clamp at -1.1, got ${state.dashCooldown}`);

  // Projectile parry reflection
  const reflected = tryDeflectProjectile(3.2, 2.0, 0.8, -10, 0, 14, 1.5, 2.0, 0, 0.15, 1.0);
  assert.ok(reflected !== null, 'Expected projectile within reach to deflect');
  assert.ok(Math.hypot(reflected.vx, reflected.vy) >= 14.5);
  assert.ok(reflected.vx > 0, 'Deflected rocket should reverse toward player aim');
  assert.ok(reflected.damage >= 90);

  const tooFar = tryDeflectProjectile(9.5, 2.0, 0.8, -10, 0, 14, 1.5, 2.0, 0, 0, null);
  assert.equal(tooFar, null);
});

test('Normal axe is hold-spammable with cooldown while Debug axe is strictly click-only with zero cooldown', () => {
  const normal = WEAPON_SPECS[0];
  // Normal axe: holding mouse fires when cooldown <= 0, blocked during cooldown
  assert.equal(resolveWeaponFireInput(normal.automatic, false, false, true, 0), true);
  assert.equal(resolveWeaponFireInput(normal.automatic, false, false, true, 0.25), false);
  assert.equal(resolveWeaponFireInput(normal.automatic, false, true, true, 0), true);

  // Debug axe: holding mouse MUST NOT attack; each fresh click fires immediately even with residual cooldown
  assert.equal(resolveWeaponFireInput(normal.automatic, true, false, true, 0), false);
  assert.equal(resolveWeaponFireInput(normal.automatic, true, true, true, 0), true);
  assert.equal(resolveWeaponFireInput(normal.automatic, true, true, false, 0.1), true);
});

test('Secret typed cheat codes parse level warps, lusty, sable, lista, and powers without R/P/M or WASD collisions', () => {
  assert.deepEqual(matchSecretCheatCode('wasdnivel1'), { type: 'level', sectorIndex: 0 });
  assert.deepEqual(matchSecretCheatCode('nivel3'), { type: 'level', sectorIndex: 2 });
  assert.deepEqual(matchSecretCheatCode('nivel5'), { type: 'level', sectorIndex: 4 });
  assert.deepEqual(matchSecretCheatCode('dios'), { type: 'god' });
  assert.deepEqual(matchSecretCheatCode('todo'), { type: 'arsenal' });
  assert.deepEqual(matchSecretCheatCode('vuelo'), { type: 'fly' });
  assert.deepEqual(matchSecretCheatCode('killall'), { type: 'killall' });
  assert.deepEqual(matchSecretCheatCode('debug'), { type: 'debug' });
  assert.deepEqual(matchSecretCheatCode('wasdlusty'), { type: 'lusty' });
  assert.deepEqual(matchSecretCheatCode('sable'), { type: 'secretSword' });
  assert.equal(matchSecretCheatCode('secret'), null);
  assert.equal(/[rpm]/.test('sable'), false, 'Sword cheat code must avoid R (reset), P (pause), M (mute)');
  assert.deepEqual(matchSecretCheatCode('lista'), { type: 'list' });
  assert.deepEqual(matchSecretCheatCode('cliche'), { type: 'cliche' });
  assert.equal(matchSecretCheatCode('wasdqefv12345'), null);
  assert.equal(matchSecretCheatCode('nivel6'), null);
  assert.ok(SECRET_CHEAT_LIST.some((c) => c.code === 'lusty'));
  assert.ok(SECRET_CHEAT_LIST.some((c) => c.code === 'sable'));
  assert.ok(SECRET_CHEAT_LIST.some((c) => c.code === 'lista'));
  assert.ok(SECRET_CHEAT_LIST.some((c) => c.code === 'cliche'));
  assert.equal(SECRET_CHEAT_LIST.some((c) => c.code === 'all'), false, 'Grab-all code must stay hidden from SECRET_CHEAT_LIST');
  const todoEntry = SECRET_CHEAT_LIST.find((c) => c.code === 'todo');
  assert.ok(todoEntry && !/booster/i.test(todoEntry.description), 'todo entry must not reveal booster grab-all secret');
});

test('3D roof collision clamps ceiling headroom, blocks roof slab edges, and supports walking on top of roofs', () => {
  const w = 8;
  const h = 6;
  const grid = new Array(w * h).fill(0);
  const elev = new Array(w * h).fill(0);
  const ceil = new Array(w * h).fill(0);
  for (let x = 0; x < w; x++) {
    grid[x] = 1;
    grid[(h - 1) * w + x] = 1;
  }
  for (let y = 0; y < h; y++) {
    grid[y * w] = 1;
    grid[y * w + (w - 1)] = 1;
  }
  // Roofed 3x3 structure at x=3..5, y=1..3 with ceil=1.65 (outer roofTop=2.01, inner roofTop=2.33)
  for (let y = 1; y <= 3; y++) {
    for (let x = 3; x <= 5; x++) {
      ceil[y * w + x] = 1.65;
    }
  }
  assert.ok(Math.abs(getRoofTopHeight(ceil, grid, w, h, 3, 2) - 2.01) < 0.001);
  assert.ok(Math.abs(getRoofTopHeight(ceil, grid, w, h, 4, 2) - 2.33) < 0.001);

  // 1. Jumping directly under ceiling clamps player head cleanly below ceil (1.65 - 0.72 = 0.93)
  const underState: UltrakillMoveState = {
    x: 4.5,
    y: 2.5,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: 0.12,
    jumpBufferTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 1,
    dashDirY: 0,
    airJumpsLeft: 0,
  };
  stepUltrakillPhysics(
    underState,
    { wishX: 0, wishY: 0, jumpPressed: true, jumpHeld: true, dashPressed: false, lookAngle: 0 },
    grid,
    elev,
    w,
    h,
    0.016,
    1,
    ceil
  );
  for (let i = 0; i < 20; i++) {
    stepUltrakillPhysics(
      underState,
      { wishX: 0, wishY: 0, jumpPressed: false, jumpHeld: true, dashPressed: false, lookAngle: 0 },
      grid,
      elev,
      w,
      h,
      0.016,
      1,
      ceil
    );
    assert.ok(
      underState.z + PLAYER_HEAD_HEIGHT <= 1.6501,
      `Player head clipped through ceiling: z=${underState.z}`
    );
  }

  // 2. Horizontal movement at mid-slab elevation (z=1.5) is blocked by roof slab edge [1.65..2.01]
  const slabBlocked = moveWithWallSlide(2.5, 2.5, 0.7, 0, 0.26, grid, w, h, elev, 1.5, 0.42, ceil);
  assert.equal(slabBlocked.collided, true);
  assert.equal(slabBlocked.x, 2.5);

  // 3. Player standing above roofTop (z=2.1) lands & stands solidly on top of roof (roofTop = 2.01)
  const roofState: UltrakillMoveState = {
    x: 3.5,
    y: 2.5,
    z: 2.2,
    vx: 0,
    vy: 0,
    vz: -1.0,
    grounded: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 1,
    dashDirY: 0,
    airJumpsLeft: 0,
  };
  for (let i = 0; i < 25; i++) {
    stepUltrakillPhysics(
      roofState,
      { wishX: 0, wishY: 0, jumpPressed: false, jumpHeld: false, dashPressed: false, lookAngle: 0 },
      grid,
      elev,
      w,
      h,
      0.016,
      1,
      ceil
    );
  }
  assert.equal(roofState.grounded, true);
  assert.ok(Math.abs(roofState.z - 2.01) < 0.02, `Expected player to stand on roof at 2.01, got ${roofState.z}`);
});

test('Shared socialist hive brain enforces O(1) thinking budget, sleeps far enemies, and caps enemy projectiles', () => {
  const w = 32;
  const h = 12;
  const grid = new Array(w * h).fill(0);
  for (let x = 0; x < w; x++) {
    grid[x] = 1;
    grid[(h - 1) * w + x] = 1;
  }
  for (let y = 0; y < h; y++) {
    grid[y * w] = 1;
    grid[y * w + (w - 1)] = 1;
  }

  // Create 20 close imps within 7 tiles and 2 distant imps beyond MAX_ACTIVE_WORLD_DIST (15)
  const swarm: Enemy[] = [];
  for (let i = 0; i < 20; i++) {
    swarm.push(
      makeEnemy({
        id: i + 1,
        kind: 'imp',
        x: 6.5 + (i % 5) * 0.8,
        y: 3.5 + Math.floor(i / 5) * 0.8,
        attackCooldown: 0,
      })
    );
  }
  const farEnemy = makeEnemy({
    id: 99,
    kind: 'trooper',
    x: 24.5, // dist = 23 > MAX_ACTIVE_WORLD_DIST (15)
    y: 5.5,
    steerX: 2.5,
    steerY: -1.5,
    cachedSight: true,
    state: 'windup',
    hasAttackToken: true,
  });
  swarm.push(farEnemy);

  // 1. Even with 20 nearby enemies, only HIVE_THINK_BUDGET_PER_FRAME (2) evaluate per frame,
  //    and when projectiles >= MAX_ENEMY_PROJECTILES (10), zero ranged windups happen.
  let cursor = 0;
  const resCapped = stepSharedHiveBrain(
    swarm,
    2.5,
    5.5,
    0,
    grid,
    w,
    h,
    cursor,
    MAX_ENEMY_PROJECTILES
  );
  assert.equal(resCapped.nearCount, 20);
  assert.equal(resCapped.evaluatedCount, HIVE_THINK_BUDGET_PER_FRAME);
  assert.equal(farEnemy.steerX, 0);
  assert.equal(farEnemy.steerY, 0);
  assert.equal(farEnemy.cachedSight, false);
  assert.equal(farEnemy.state, 'chase');
  assert.equal(farEnemy.hasAttackToken, false);
  assert.equal(resCapped.activeAttackers, 0, 'Enemy projectile ceiling must suppress new ranged windups');
  assert.ok(swarm[0].steerX !== 0 || swarm[0].steerY !== 0, 'Evaluated enemy receives shared steering');

  // 2. Round-robin cycling covers the swarm over subsequent ticks while maintaining budget=2
  cursor = resCapped.nextCursor;
  const resOpen = stepSharedHiveBrain(swarm, 2.5, 5.5, 0, grid, w, h, cursor, 0);
  assert.equal(resOpen.evaluatedCount, HIVE_THINK_BUDGET_PER_FRAME);
  assert.notEqual(resOpen.nextCursor, cursor);
  assert.ok(resOpen.activeAttackers >= 1 && resOpen.activeAttackers <= 2);
  assert.ok(MAX_ACTIVE_WORLD_DIST <= 15);
});

test('Base axe blocks close-range projectiles without looking obvious from afar, and Red Plasma Sword has automatic melee behavior with 4.15 range and fair 0.48s cooldown', () => {
  // Close safety bubble blocks near-point-blank projectiles (dist <= 1.45) even off-axis
  assert.equal(canBlockProjectile(1.0, 2.0, 2.0, 2.0, 0), true);
  // Frontal projectile right near blade reach (1.85 <= 2.05) is blocked
  assert.equal(canBlockProjectile(3.85, 2.1, 2.0, 2.0, 0), true);
  // Mid/far projectile (3.5+ tiles out) is NOT obviously blocked from far away
  assert.equal(canBlockProjectile(5.6, 2.1, 2.0, 2.0, 0), false);
  assert.equal(canBlockProjectile(7.0, 2.0, 2.0, 2.0, 0), false);

  const axe = WEAPON_SPECS[0];
  const sword = WEAPON_SPECS[5];
  assert.equal(sword.damage, 88, 'Red Plasma Sword must deal +60% more damage than base axe (88 vs 55)');
  assert.equal(sword.meleeRange, 4.15, 'Red Plasma Sword must keep its 4.15 extended reach');
  assert.ok((sword.meleeRange ?? 0) > (axe.meleeRange ?? 0), 'Red Plasma Sword must have longer reach than base axe');
  assert.equal(sword.cooldown, 0.48);
  assert.ok(sword.cooldown > axe.cooldown, 'Red Plasma Sword must have higher cooldown than base axe');
  assert.equal(sword.automatic, true);
  assert.equal(sword.isMelee, true);
});

test('Succubus Abyssal Barrier absorbs damage, stuns on break, and partially regenerates HP on timeout', () => {
  const succubus = makeEnemy({
    id: 50,
    kind: 'succubus',
    x: 12,
    y: 12,
    hp: 3000,
    maxHp: 3800,
    shieldCooldown: 0.1,
  });

  // 1. Shield activates once HP <= 88% and cooldown elapses
  const act = stepSuccubusShield(succubus, 0.2);
  assert.equal(act.event, 'activated');
  assert.equal(succubus.shieldHp, SUCCUBUS_SHIELD_MAX_HP);
  assert.ok(succubus.shieldTimer > 4.0);

  // 2. Partial damage chips shield without hurting HP
  const chip = applyDamageWithShield(succubus, 120);
  assert.equal(chip.shieldBroken, false);
  assert.equal(chip.hpDamage, 0);
  assert.equal(succubus.hp, 3000);
  assert.equal(succubus.shieldHp, SUCCUBUS_SHIELD_MAX_HP - 120);

  // 3. Failing to break shield before timer expires heals Succubus partially
  const regen = stepSuccubusShield(succubus, 10.0);
  assert.equal(regen.event, 'regenerated');
  assert.ok(regen.healAmount > 0);
  assert.equal(succubus.hp, 3000 + regen.healAmount);
  assert.equal(succubus.shieldHp, 0);

  // 4. Breaking a fresh shield spills excess damage into HP and flags shieldBroken
  succubus.hp = 2500;
  succubus.shieldCooldown = 0;
  const act2 = stepSuccubusShield(succubus, 0.05);
  assert.equal(act2.event, 'activated');
  const hpBeforeBreak = succubus.hp;
  const brk = applyDamageWithShield(succubus, SUCCUBUS_SHIELD_MAX_HP + 40);
  assert.equal(brk.shieldBroken, true);
  assert.equal(succubus.shieldHp, 0);
  assert.equal(succubus.hp, hpBeforeBreak - 40);
});

test('DLC Cliche Survivor Hell arena pentagrams, R5/10/15/20 boss schedule, 5 vs 3 boosters, R10 Plasma Axe, and ammo packs', () => {
  const hellArena = HELL_ARENA_SECTOR;
  assert.equal(hellArena.floorTexId, 3);
  assert.equal(CLICHE_PENTAGRAMS.length, 5);
  for (const pt of CLICHE_PENTAGRAMS) {
    assert.equal(
      isPositionClear(pt.x, pt.y, 0.72, hellArena.grid, hellArena.width, hellArena.height, hellArena.elevations, 0, 0.42),
      true,
      `Pentagram at (${pt.x}, ${pt.y}) must sit on clear walkable Hell arena floor`
    );
  }

  // Waves spawn on pentagrams; R5 Cyberdemon, R10 Succubus, R15 Cyberdemon + Succubus, R20 Helllord Final Boss
  const r1 = buildClicheWave(1, CLICHE_PENTAGRAMS);
  assert.equal(r1.isBossRound, false);
  assert.ok(r1.spawns.length >= 4);
  assert.equal(isClicheBoosterRound(0), false);
  assert.equal(isClicheBoosterRound(1), true);
  assert.equal(isClicheBossRound(1), false);
  assert.equal(getClicheBoosterChoiceCount(1), 3);

  const r5 = buildClicheWave(5, CLICHE_PENTAGRAMS);
  assert.equal(r5.isBossRound, true);
  assert.equal(r5.spawns[0].kind, 'cyberdemon');
  assert.equal(isClicheBossRound(5), true);
  assert.equal(getClicheBoosterChoiceCount(5), 5);

  const r10 = buildClicheWave(10, CLICHE_PENTAGRAMS);
  assert.equal(r10.isBossRound, true);
  assert.equal(r10.spawns[0].kind, 'succubus');
  assert.equal(getClicheBoosterChoiceCount(10), 5);

  const r15 = buildClicheWave(15, CLICHE_PENTAGRAMS);
  assert.equal(r15.isBossRound, true);
  assert.ok(r15.spawns.some((s) => s.kind === 'cyberdemon'), 'Round 15 must spawn Cyberdemon');
  assert.ok(r15.spawns.some((s) => s.kind === 'succubus'), 'Round 15 must spawn Succubus simultaneously');
  assert.equal(getClicheBoosterChoiceCount(15), 5);

  const r20 = buildClicheWave(20, CLICHE_PENTAGRAMS);
  assert.equal(r20.isBossRound, true);
  assert.equal(r20.spawns[0].kind, 'helllord', 'Round 20 must spawn Helllord final boss');
  assert.equal(getClicheBoosterChoiceCount(20), 5);

  // Hell aesthetic is active ONLY on Round 20 of Cliche Survivor
  assert.equal(isClicheHellRound(1), false);
  assert.equal(isClicheHellRound(5), false);
  assert.equal(isClicheHellRound(10), false);
  assert.equal(isClicheHellRound(15), false);
  assert.equal(isClicheHellRound(19), false);
  assert.equal(isClicheHellRound(20), true);
  assert.equal(isClicheHellRound(21), false);
  assert.equal(isClicheHellRound(40), false);

  // Round 10 unlock grants Plasma Axe ONLY in Cliche Survivor mode
  assert.equal(shouldUnlockPlasmaAxeOnRoundClear(10, true), true);
  assert.equal(shouldUnlockPlasmaAxeOnRoundClear(10, false), false);
  assert.equal(shouldUnlockPlasmaAxeOnRoundClear(5, true), false);
  assert.equal(shouldUnlockPlasmaAxeOnRoundClear(15, true), false);

  // Uncapped ammo in DLC mode: ammo accumulates beyond normal limits with zero max cap
  const stackedAmmo = addUncappedAmmo({ bullets: 980, shells: 395, cells: 690 }, { bullets: 140, shells: 45, cells: 80 });
  assert.equal(stackedAmmo.bullets, 1120);
  assert.equal(stackedAmmo.shells, 440);
  assert.equal(stackedAmmo.cells, 770);

  // +6% buffed rarity tiers scale weapon damage (10, 13, 17, 22, 28) and Mythic i-frames (0.22s)
  assert.equal(RARITY_META.comun.dmgBonusPct, 10);
  assert.equal(RARITY_META.raro.dmgBonusPct, 13);
  assert.equal(RARITY_META.epico.dmgBonusPct, 17);
  assert.equal(RARITY_META.legendario.dmgBonusPct, 22);
  assert.equal(RARITY_META.mitico.dmgBonusPct, 28);
  assert.ok(RARITY_META.mitico.weight <= 5, 'Mythic dash i-frame tier must stay ultra-rare');
  assert.equal(DASH_IFRAME_DURATION, 0.22);
  assert.ok(DASH_IFRAME_GUARD_COOLDOWN >= 0.6);

  // Deterministic choice generation: 5 choices on boss rounds, 3 choices on normal rounds
  let mods = createDefaultDlcModifiers();
  assert.equal(mods.dashMaxPct, 1);
  let seed = 0.13;
  const detRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const normalChoices = generateBoosterChoices(mods, [true, true, true, false, false, false], 2, detRng);
  assert.equal(normalChoices.length, 3);

  const choices = generateBoosterChoices(mods, [true, true, true, true, true, false], 5, detRng);
  assert.equal(choices.length, 5);

  // Even if all 6 weapon slots (including secret sword slot 5) are passed true, Arena NEVER offers sword boosters,
  // offers ammo_pack and dash_max options when dashMaxPct < 2.0, and stops offering dash_max once capped at 200%.
  let sawAmmoPack = false;
  let sawDashMax = false;
  for (let round = 1; round <= 24; round++) {
    const arenaChoices = generateBoosterChoices(mods, [true, true, true, true, true, true], round, detRng);
    assert.equal(arenaChoices.length, round % 5 === 0 ? 5 : 3);
    for (const opt of arenaChoices) {
      assert.notEqual(opt.weaponId, 5, 'Arena mode must never offer Red Plasma Sword upgrades');
      if (opt.kind === 'ammo_pack') {
        sawAmmoPack = true;
        const g = collectBoosterAmmoGain([opt]);
        assert.ok(g.bullets + g.shells + g.cells > 0, 'ammo_pack must grant finite positive ammo');
      }
      if (opt.kind === 'dash_max') {
        sawDashMax = true;
      }
    }
  }
  assert.equal(sawAmmoPack, true, 'Booster pool must surface weapon ammo_pack options');
  assert.equal(sawDashMax, true, 'Booster pool must surface dash_max percentage options');

  const cappedMods: typeof mods = { ...createDefaultDlcModifiers(), dashMaxPct: 2.0 };
  for (let round = 1; round <= 24; round++) {
    const postCapChoices = generateBoosterChoices(cappedMods, [true, true, true, true, true, false], round, detRng);
    for (const opt of postCapChoices) {
      assert.notEqual(opt.kind, 'dash_max', 'dash_max must stop spawning once capped at 200%');
    }
  }

  // Boss kill unlocks Debug Mode ONLY in Sector 5 campaign, never in Arena (DLC) mode
  assert.equal(shouldUnlockDebugOnBossKill(true, true, false, false), true);
  assert.equal(shouldUnlockDebugOnBossKill(true, true, false, true), false);
  assert.equal(shouldUnlockDebugOnBossKill(true, true, true, false), false);
  assert.equal(shouldUnlockDebugOnBossKill(false, true, false, false), false);

  mods = applyBoosterToModifiers(mods, {
    id: 'dmg_1_raro',
    rarity: 'raro',
    title: 'PISTOLA +13% DAÑO',
    description: '',
    statTag: '+13% DAÑO',
    kind: 'weapon_dmg',
    weaponId: 1,
    value: 0.13,
  });
  assert.equal(mods.weaponDamageMult[1], 1.13);

  mods = applyBoosterToModifiers(mods, {
    id: 'axe_parry',
    rarity: 'epico',
    title: 'HACHA BASE PARRY',
    description: '',
    statTag: 'PARRY',
    kind: 'axe_parry',
    value: 1,
  });
  assert.equal(mods.baseAxeParry, true);

  mods = applyBoosterToModifiers(mods, {
    id: 'dash_speed_9',
    rarity: 'comun',
    title: '+9% VEL',
    description: '',
    statTag: '+9%',
    kind: 'dash_speed',
    value: 0.09,
  });
  mods = applyBoosterToModifiers(mods, {
    id: 'dash_dist_9',
    rarity: 'comun',
    title: '+9% DIST',
    description: '',
    statTag: '+9%',
    kind: 'dash_dist',
    value: 0.09,
  });
  mods = applyBoosterToModifiers(mods, {
    id: 'dash_max_epico_31',
    rarity: 'epico',
    title: 'RESERVA DASH +31%',
    description: '',
    statTag: '+31% DASH MÁX.',
    kind: 'dash_max',
    value: 0.31,
  });
  assert.equal(mods.dashMaxPct, 1.31);
  // Stacking multiple dash_max boosters caps strictly at 2.0 (200%)
  for (let k = 0; k < 5; k++) {
    mods = applyBoosterToModifiers(mods, {
      id: 'dash_max_mitico_56',
      rarity: 'mitico',
      title: 'RESERVA DASH +56%',
      description: '',
      statTag: '+56% DASH MÁX.',
      kind: 'dash_max',
      value: 0.56,
    });
  }
  assert.equal(mods.dashMaxPct, 2.0, 'dashMaxPct must clamp strictly at 200% (2.0)');

  mods = applyBoosterToModifiers(mods, {
    id: 'dash_iframes',
    rarity: 'mitico',
    title: 'ESQUIVA FANTASMA',
    description: '',
    statTag: '0.22s I-FRAMES',
    kind: 'dash_iframes',
    value: DASH_IFRAME_DURATION,
  });
  assert.equal(mods.dashSpeedMult, 1.09);
  assert.equal(mods.dashDurationMult, 1.09);
  assert.equal(mods.dashIframes, true);

  // Secret 'all' booster application equips ALL offered boosters simultaneously
  const allMods = applyAllBoostersToModifiers(createDefaultDlcModifiers(), choices);
  let appliedAny = false;
  for (let i = 0; i < 5; i++) {
    if (allMods.weaponDamageMult[i] > 1) appliedAny = true;
  }
  assert.ok(
    appliedAny ||
      allMods.baseAxeParry ||
      allMods.dashIframes ||
      allMods.dashSpeedMult > 1 ||
      allMods.dashDurationMult > 1 ||
      allMods.dashCooldownMult < 1 ||
      allMods.dashMaxPct > 1,
    'applyAllBoostersToModifiers must apply every offered booster'
  );

  // Dash physics modifiers scale velocity, duration, cooldown, and fractional maxDashCharges (135%..200%) cleanly
  const grid = [
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
  ];
  const elev = new Array(30).fill(0);
  const dashState: UltrakillMoveState = {
    x: 1.5,
    y: 1.5,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: 0.12,
    jumpBufferTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 1,
    dashDirY: 0,
    airJumpsLeft: 0,
  };
  const d = stepUltrakillPhysics(
    dashState,
    { wishX: 1, wishY: 0, jumpPressed: false, jumpHeld: false, dashPressed: true, lookAngle: 0 },
    grid,
    elev,
    10,
    3,
    0.016,
    1.35,
    undefined,
    { speedMult: 1.08, durationMult: 1.06, cooldownMult: 0.92 }
  );
  assert.equal(d.didDash, true);
  assert.ok(dashState.vx > 15.0, `Expected boosted dash speed > 15.0, got ${dashState.vx}`);
  assert.ok(dashState.dashTimer > 0.40, `Expected boosted dash duration > 0.40, got ${dashState.dashTimer}`);
  assert.ok(dashState.dashCooldown < 1.02, `Expected reduced dash cooldown < 1.02, got ${dashState.dashCooldown}`);
  // Recharge to 135% cap
  for (let i = 0; i < 120; i++) {
    stepUltrakillPhysics(
      dashState,
      { wishX: 0, wishY: 0, jumpPressed: false, jumpHeld: false, dashPressed: false, lookAngle: 0 },
      grid,
      elev,
      10,
      3,
      0.016,
      1.35,
      undefined,
      { speedMult: 1.08, durationMult: 1.06, cooldownMult: 0.92 }
    );
  }
  const expectedMinCd = -1.1 * 0.92 * 0.35;
  assert.ok(
    Math.abs(dashState.dashCooldown - expectedMinCd) < 0.01,
    `Expected fractional 135% dash clamp at ${expectedMinCd.toFixed(3)}, got ${dashState.dashCooldown.toFixed(3)}`
  );
});

test('Helllord Round 20 Final Boss Hive AI winds up close-range claw attack and long-range fireball/infernal attacks', () => {
  const w = 16;
  const h = 16;
  const grid = new Array(w * h).fill(0);
  for (let x = 0; x < w; x++) {
    grid[x] = 1;
    grid[(h - 1) * w + x] = 1;
  }
  for (let y = 0; y < h; y++) {
    grid[y * w] = 1;
    grid[y * w + (w - 1)] = 1;
  }

  const helllordClose = makeEnemy({
    id: 700,
    kind: 'helllord',
    x: 5.5,
    y: 5.5,
    hp: HELLLORD_MAX_HP,
    maxHp: HELLLORD_MAX_HP,
    speed: 4.85,
    radius: 0.72,
    attackCooldown: 0,
  });
  const resClose = stepSharedHiveBrain([helllordClose], 7.5, 5.5, 0, grid, w, h, 0, 0, 3);
  assert.equal(resClose.telegraphedKind, 'helllord');
  assert.equal(helllordClose.state, 'windup');
  assert.equal(helllordClose.attackPattern, 1, 'Close player (<3.25) must wind up claw attackPattern=1');

  const helllordFar = makeEnemy({
    id: 701,
    kind: 'helllord',
    x: 3.5,
    y: 5.5,
    hp: HELLLORD_MAX_HP,
    maxHp: HELLLORD_MAX_HP,
    speed: 4.85,
    radius: 0.72,
    attackCooldown: 0,
  });
  stepSharedHiveBrain([helllordFar], 12.5, 5.5, 0, grid, w, h, 0, 0, 3);
  assert.equal(helllordFar.state, 'windup');
  assert.ok(helllordFar.attackPattern === 0 || helllordFar.attackPattern === 2, 'Ranged Helllord winds up fireball or infernal storm');
});

test('Cliche Boss rounds 5/10/15/20 spawn zero normal escorts, R15 nerfs damage by 60% and fire rate, R5/R10/R20 are buffed, and R15 shows dual boss HUD bars', () => {
  const w5 = buildClicheWave(5).spawns;
  assert.deepEqual(w5.map((s) => s.kind), ['cyberdemon'], 'Round 5 spawns ONLY Cyberdemon');

  const w10 = buildClicheWave(10).spawns;
  assert.deepEqual(w10.map((s) => s.kind), ['succubus'], 'Round 10 spawns ONLY Succubus');

  const w15 = buildClicheWave(15).spawns;
  assert.deepEqual(
    w15.map((s) => s.kind).sort(),
    ['cyberdemon', 'succubus'],
    'Round 15 spawns ONLY Cyberdemon and Succubus with zero normal enemies'
  );

  const w20 = buildClicheWave(20).spawns;
  assert.deepEqual(w20.map((s) => s.kind), ['helllord'], 'Round 20 spawns ONLY Helllord');

  assert.equal(HELLLORD_MAX_HP, 4200, 'Base Helllord constant remains 4200 while R20 boss scales up to 6400');
  assert.equal(getBossMaxHp('helllord', true, 20), 6400, 'Round 20 Helllord boss HP buffed to 6400');
  assert.equal(getClicheBossDamageMultiplier(true, 15), 0.4, 'Round 15 bosses stay untouched at 0.4x damage');
  assert.equal(getClicheBossCooldownMultiplier(true, 15), 1.9, 'Round 15 bosses stay untouched at 1.9x cooldown');
  assert.equal(getClicheBossDamageMultiplier(true, 5), 1.25);
  assert.equal(getClicheBossDamageMultiplier(true, 10), 1.28);
  assert.equal(getClicheBossDamageMultiplier(true, 20), 1.32);

  const dualBosses = [
    makeEnemy({
      id: 901,
      kind: 'cyberdemon',
      x: 10,
      y: 10,
      hp: CYBERDEMON_MAX_HP,
      maxHp: CYBERDEMON_MAX_HP,
    }),
    makeEnemy({
      id: 902,
      kind: 'succubus',
      x: 12,
      y: 10,
      hp: SUCCUBUS_MAX_HP,
      maxHp: SUCCUBUS_MAX_HP,
      shieldHp: 500,
      shieldMaxHp: 900,
      shieldTimer: 4.2,
    }),
    makeEnemy({
      id: 903,
      kind: 'trooper',
      x: 14,
      y: 10,
      hp: 50,
      maxHp: 50,
    }),
  ];
  const hudList = extractBossHudList(dualBosses);
  assert.equal(hudList.length, 2, 'Round 15 HUD must expose both Cyberdemon and Succubus boss bars');
  assert.equal(hudList[0].kind, 'cyberdemon');
  assert.equal(hudList[1].kind, 'succubus');
  assert.equal(hudList[1].shieldHp, 500);
});

test('Super Armor unlocks at Round 5 with 200 cap and 50/50 split (no phantom damage), while Round 25 V2 ends Cliche Survivor (no Round 26) and v2 cheat triggers in Normal Mode', () => {
  // Base armor: 50/50 split (6 damage -> 3 HP, 3 armor, 0 phantom)
  const baseDmg = applyDamageWithArmor(100, 50, 6, false);
  assert.equal(baseDmg.hpDamage, 3);
  assert.equal(baseDmg.absorbed, 3);
  assert.equal(baseDmg.phantomSaved, 0);
  assert.equal(baseDmg.hp, 97);
  assert.equal(baseDmg.armor, 47);

  // Nerfed Super Armor: cap 200, same 50/50 split with zero phantom damage
  const superDmg = applyDamageWithArmor(100, 200, 6, true);
  assert.equal(superDmg.hpDamage, 3);
  assert.equal(superDmg.absorbed, 3);
  assert.equal(superDmg.phantomSaved, 0);
  assert.equal(superDmg.hp, 97);
  assert.equal(superDmg.armor, 197);

  // Super Armor unlocks starting Round 5 only in DLC mode
  assert.equal(shouldUnlockSuperArmor(true, 4), false);
  assert.equal(shouldUnlockSuperArmor(true, 5), true);
  assert.equal(shouldUnlockSuperArmor(true, 25), true);
  assert.equal(shouldUnlockSuperArmor(false, 5), false);

  // Normal mode Cyberdemon & Succubus base constants preserved, R5/R10/R20/R25 buffed, R15 untouched
  assert.equal(CYBERDEMON_MAX_HP, 2600);
  assert.equal(SUCCUBUS_MAX_HP, 3800);
  assert.equal(getBossMaxHp('cyberdemon', true, 5), 3600);
  assert.equal(getBossMaxHp('succubus', true, 10), 5200);
  assert.equal(getBossMaxHp('cyberdemon', true, 15), 2600);
  assert.equal(getBossMaxHp('succubus', true, 15), 3800);
  assert.equal(getBossMaxHp('helllord', true, 20), 6400);
  assert.equal(getBossMaxHp('v2', true, 25), 4600);
  assert.equal(getClicheBossDamageMultiplier(true, 5), 1.25);
  assert.equal(getClicheBossDamageMultiplier(true, 10), 1.28);
  assert.equal(getClicheBossDamageMultiplier(true, 15), 0.4);
  assert.equal(getClicheBossDamageMultiplier(true, 20), 1.32);
  assert.equal(getClicheBossDamageMultiplier(true, 25), 1.15);
  assert.equal(getClicheBossCooldownMultiplier(true, 5), 0.85);
  assert.equal(getClicheBossCooldownMultiplier(true, 10), 0.84);
  assert.equal(getClicheBossCooldownMultiplier(true, 15), 1.9);
  assert.equal(getClicheBossCooldownMultiplier(true, 20), 0.82);
  assert.equal(getClicheBossCooldownMultiplier(true, 25), 0.92);

  // Round 25 spawns ONLY V2, ends the run with NO Round 26, and keeps Hell aesthetic exclusively at Round 20
  assert.equal(CLICHE_MAX_ROUND, 25);
  assert.equal(V2_MAX_HP, 3600);
  const w25 = buildClicheWave(25);
  assert.deepEqual(w25.spawns.map((s) => s.kind), ['v2']);
  assert.equal(isClicheFinalRound(25), true);
  assert.equal(isClicheFinalRound(24), false);
  assert.equal(isClicheBoosterRound(25), false, 'Round 25 must NOT offer Round 26 booster screen');
  assert.equal(isClicheHellRound(25), false, 'Hell aesthetic stays strictly on Round 20');
  assert.equal(isClicheHellRound(20), true);

  // Normal mode cheat code "v2" matches properly
  assert.deepEqual(matchSecretCheatCode('xyzv2'), { type: 'v2' });

  // V2 Hive AI behaves as an ultra-fast aerial boss with fast windup and valid TP-dash flanking
  const w = 16;
  const h = 16;
  const grid = new Array(w * h).fill(0);
  for (let x = 0; x < w; x++) {
    grid[x] = 1;
    grid[(h - 1) * w + x] = 1;
  }
  for (let y = 0; y < h; y++) {
    grid[y * w] = 1;
    grid[y * w + (w - 1)] = 1;
  }
  const v2Enemy = makeEnemy({
    id: 950,
    kind: 'v2',
    x: 4.5,
    y: 5.5,
    hp: V2_MAX_HP,
    maxHp: V2_MAX_HP,
    speed: 7.4,
    radius: 0.64,
    attackCooldown: 0,
  });
  const resV2 = stepSharedHiveBrain([v2Enemy], 11.5, 5.5, 0, grid, w, h, 0, 0, 3);
  assert.equal(resV2.telegraphedKind, 'v2');
  assert.equal(v2Enemy.state, 'windup');
  assert.ok(v2Enemy.stateTimer >= 0.42 && v2Enemy.stateTimer <= 0.56, 'V2 windup gives player clear reaction time');
  assert.ok(Math.hypot(v2Enemy.steerX, v2Enemy.steerY) > 6.5, 'V2 moves quickly with lateral strafe');

  // When player gets too close (< 6.0), V2 actively backs away to maintain combat distance
  const v2Close = makeEnemy({
    id: 951,
    kind: 'v2',
    x: 6.5,
    y: 5.5,
    hp: V2_MAX_HP,
    maxHp: V2_MAX_HP,
    speed: 7.4,
    radius: 0.64,
    attackCooldown: 1.0,
  });
  stepSharedHiveBrain([v2Close], 10.0, 5.5, 0, grid, w, h, 0, 0, 3);
  assert.ok(v2Close.steerX < -1.0, 'V2 backs away from player when distance < 6.0');

  const tpSpot = computeV2TeleportSpot(4.5, 5.5, 11.0, 8.5, 1, grid, w, h, undefined, 0.64);
  assert.ok(tpSpot !== null, 'V2 must find a valid short lateral teleport spot');
  const shiftDist = Math.hypot(tpSpot!.x - 4.5, tpSpot!.y - 5.5);
  const tpPlayerDist = Math.hypot(tpSpot!.x - 11.0, tpSpot!.y - 8.5);
  assert.ok(shiftDist >= 1.8 && shiftDist <= 5.4, `V2 TP must be short <=5.4m shift, got ${shiftDist.toFixed(2)}`);
  assert.ok(tpPlayerDist >= 5.6, `V2 TP must keep distance from player, got ${tpPlayerDist.toFixed(2)}`);
  const uOrigX = (4.5 - 11.0) / Math.hypot(4.5 - 11.0, 5.5 - 8.5);
  const uOrigY = (5.5 - 8.5) / Math.hypot(4.5 - 11.0, 5.5 - 8.5);
  const forwardDot = ((tpSpot!.x - 11.0) * uOrigX + (tpSpot!.y - 8.5) * uOrigY) / tpPlayerDist;
  assert.ok(forwardDot >= 0.45, `V2 TP must never spawn behind player (dot=${forwardDot.toFixed(2)})`);

  // Base axe weaponId 0 damage boosters propagate cleanly to Hacha de Plasma / Espada Roja (slot 5)
  const baseMods = createDefaultDlcModifiers();
  const upgradedAxe = applyBoosterToModifiers(baseMods, {
    id: 'dmg_0_raro',
    rarity: 'raro',
    title: 'HACHA +13% DAÑO',
    description: 'test',
    statTag: '+13% DAÑO',
    kind: 'weapon_dmg',
    weaponId: 0,
    value: 0.13,
  });
  assert.equal(upgradedAxe.weaponDamageMult[0], 1.13);
  assert.equal(upgradedAxe.weaponDamageMult[5], 1.13);
});

test('Normal Mode buffs Cyberdemon & Lusty +30% in HP and damage, and clean V2 defeat reveals lista Easter Egg', () => {
  // Normal Mode (+30% HP and +30% damage) vs Cliche Survivor DLC
  assert.equal(getBossMaxHp('cyberdemon', false), Math.round(CYBERDEMON_MAX_HP * 1.3));
  assert.equal(getBossMaxHp('succubus', false), Math.round(SUCCUBUS_MAX_HP * 1.3));
  assert.equal(getBossMaxHp('cyberdemon', true), CYBERDEMON_MAX_HP);
  assert.equal(getBossMaxHp('succubus', true), SUCCUBUS_MAX_HP);

  assert.equal(getBossDamageMultiplier('cyberdemon', false, 1), 1.3);
  assert.equal(getBossDamageMultiplier('succubus', false, 1), 1.3);
  assert.equal(getBossDamageMultiplier('v2', false, 1), 1);
  assert.equal(getBossDamageMultiplier('cyberdemon', true, 15), 0.4);
  assert.equal(getBossDamageMultiplier('succubus', true, 10), 1.28);

  // Clean Normal Mode V2 kill (no todo/dios/debug) reveals "lista" Easter Egg
  assert.equal(shouldRevealListaEasterEgg('v2', false, false), true);
  assert.equal(shouldRevealListaEasterEgg('v2', false, true), false);
  assert.equal(shouldRevealListaEasterEgg('v2', true, false), false);
  assert.equal(shouldRevealListaEasterEgg('cyberdemon', false, false), false);
  assert.equal(shouldRevealListaEasterEgg('succubus', false, false), false);
});

test('Predictive boss aiming leads strafing players accurately for Cliche rounds 5/10/15/20', () => {
  // Shooter at (0,0), target at (10,0) strafing +Y at 7.0 u/s, projectile speed 10.0 u/s
  const staticAng = Math.atan2(0 - 0, 10 - 0);
  const leadAng = computePredictiveAimAngle(0, 0, 10, 0, 0, 7.0, 10.0, 0.9, 0.68);
  assert.ok(leadAng > staticAng + 0.35, `Expected strong positive lead angle for +Y strafing target, got ${leadAng}`);
  assert.ok(leadAng < 0.75, `Lead angle should stay realistic inside interception cone, got ${leadAng}`);

  // Stationary target yields exact bearing
  const stillAng = computePredictiveAimAngle(2, 3, 9, 7, 0, 0, 10.0, 0.9, 0.68);
  assert.ok(Math.abs(stillAng - Math.atan2(4, 7)) < 1e-6);
});

test('Jojo Easter Egg cheat matches "jojo" and computes 5x axe nail damage with 5-shot 1s reload', () => {
  assert.deepEqual(matchSecretCheatCode('jojo'), { type: 'jojo' });
  assert.deepEqual(matchSecretCheatCode('xxJOJO'), { type: 'jojo' });
  assert.ok(SECRET_CHEAT_LIST.some((c) => c.code === 'jojo'));
  assert.equal(JOJO_CLIP_SIZE, 5);
  assert.equal(JOJO_RELOAD_SECONDS, 1.0);
  assert.equal(JOJO_NAIL_DAMAGE_MULT, 5);
  assert.equal(computeJojoNailDamage(1), WEAPON_SPECS[0].damage * 5);
  assert.equal(computeJojoNailDamage(1), 275);
  assert.equal(computeJojoNailDamage(1.25), Math.round(WEAPON_SPECS[0].damage * 1.25 * 5));
});





