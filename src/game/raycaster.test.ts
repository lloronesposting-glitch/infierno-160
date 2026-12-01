import test from 'node:test';
import assert from 'node:assert/strict';
import { CLICHE_PENTAGRAMS } from './dlcChicle';
import { HELL_ARENA_SECTOR, SECTORS } from './maps';
import { DoomRaycaster, MAX_ONSCREEN_ENEMIES, MAX_RENDER_DIST } from './raycaster';
import {
  BOSS_SPRITE_SIZE,
  getGameAssets,
  HELLLORD_SPRITE_SIZE,
  JOJO_HAND_H,
  JOJO_HAND_W,
  SUCCUBUS_SPRITE_SIZE,
  V2_SPRITE_SIZE,
  WEAPON_H,
  WEAPON_W,
} from './textures';
import { RENDER_H, RENDER_W, WeaponId } from './types';

function createMockCtx(w = RENDER_W, h = RENDER_H) {
  const buf = new Uint8ClampedArray(w * h * 4);
  const imageData = { data: buf, width: w, height: h } as unknown as ImageData;
  const ctx = {
    createImageData: (cw: number, ch: number) => {
      const b = new Uint8ClampedArray(cw * ch * 4);
      return { data: b, width: cw, height: ch } as unknown as ImageData;
    },
    putImageData: (img: ImageData) => {
      if (img.data.length === buf.length) {
        buf.set(img.data);
      }
    },
  } as unknown as CanvasRenderingContext2D;
  return { ctx, u32: new Uint32Array(buf.buffer), u8: buf };
}

test('raycaster overwrites 100% of pixels across normal, terrace, roofed lab, and IDCLIP void cameras (zero HOM/slime trails)', () => {
  const { ctx, u32, u8 } = createMockCtx();
  const raycaster = new DoomRaycaster(ctx);
  const assets = getGameAssets();
  const s1 = SECTORS[0];

  const viewpoints = [
    { x: 2.5, y: 22.8, z: 0, angle: 0, pitch: 0 },
    { x: 23.5, y: 18.2, z: 0.9, angle: -Math.PI / 2, pitch: -14 },
    { x: 18.0, y: 13.5, z: 1.5, angle: Math.PI * 0.75, pitch: 14 },
    { x: 20.5, y: 3.5, z: 2.4, angle: 0.2, pitch: 0 },
    // Simulated IDCLIP out-of-bounds / void camera positions
    { x: -4.5, y: -3.5, z: 4.5, angle: 0.7, pitch: -10 },
    { x: s1.width + 6.5, y: s1.height + 4.5, z: -1.0, angle: 2.4, pitch: 12 },
  ];

  const SENTINEL = 0xdeadbeef;
  for (const vp of viewpoints) {
    u32.fill(SENTINEL);
    raycaster.renderFrame(
      ctx,
      assets,
      s1.grid,
      s1.elevations,
      s1.ceilings,
      s1.width,
      s1.height,
      s1.floorTexId,
      s1.ceilingTint,
      vp.x,
      vp.y,
      vp.z,
      vp.angle,
      vp.pitch,
      true,
      0,
      0,
      0,
      0,
      [],
      [],
      [],
      [],
      2,
      0,
      0,
      0,
      false,
      true,
      1.25
    );

    for (let i = 0; i < u32.length; i++) {
      assert.notEqual(u32[i], SENTINEL, `Stale sentinel pixel at index ${i} for viewpoint (${vp.x}, ${vp.y})`);
      assert.equal(u8[i * 4 + 3], 255, `Transparent pixel at index ${i} for viewpoint (${vp.x}, ${vp.y})`);
    }
  }
});

test('all 6 weapon viewmodels sit on the right side with zero left-hand pixels', () => {
  const assets = getGameAssets();
  const ids: WeaponId[] = [0, 1, 2, 3, 4, 5];

  for (const id of ids) {
    for (const pose of ['idle', 'fire'] as const) {
      const sprite = assets.weapons[id][pose];
      assert.equal(sprite.length, WEAPON_W * WEAPON_H);

      let leftSidePixels = 0;
      let rightSidePixels = 0;
      for (let y = 0; y < WEAPON_H; y++) {
        for (let x = 0; x < WEAPON_W; x++) {
          if (sprite[y * WEAPON_W + x] === 0) continue;
          if (x < WEAPON_W * 0.4) leftSidePixels++;
          if (x >= WEAPON_W * 0.52) rightSidePixels++;
        }
      }

      assert.equal(
        leftSidePixels,
        0,
        `Weapon ${id} (${pose}) should have zero pixels on the left side (got ${leftSidePixels})`
      );
      assert.ok(
        rightSidePixels >= 80,
        `Weapon ${id} (${pose}) should be positioned on the right side (got ${rightSidePixels})`
      );
    }
  }
});

test('active axe slash draws red-textured pixels along 70-degree diagonal at mid-screen', () => {
  const { ctx, u8 } = createMockCtx();
  const raycaster = new DoomRaycaster(ctx);
  const assets = getGameAssets();
  const s1 = SECTORS[0];

  raycaster.renderFrame(
    ctx,
    assets,
    s1.grid,
    s1.elevations,
    s1.ceilings,
    s1.width,
    s1.height,
    s1.floorTexId,
    s1.ceilingTint,
    2.5,
    22.8,
    0,
    0,
    0,
    true,
    0,
    0,
    0,
    0,
    [],
    [],
    [],
    [],
    0,
    0,
    0,
    0,
    true,
    true,
    1.0,
    0.5
  );

  // Sample mid-screen around (64, 64) and upper/lower 70-degree diagonal band
  let redSlashPixels = 0;
  for (let py = 22; py <= 106; py++) {
    for (let px = 38; px <= 90; px++) {
      const idx = (py * RENDER_W + px) * 4;
      const r = u8[idx];
      const g = u8[idx + 1];
      const b = u8[idx + 2];
      if (r >= 170 && r > g * 2.2 && r > b * 2.2) {
        redSlashPixels++;
      }
    }
  }
  assert.ok(redSlashPixels >= 85, `Expected >=85 red slash pixels at mid-screen, got ${redSlashPixels}`);
});

test('raycaster renders towering 128x128 Cyberdemon boss, red demonic banners, and rocket projectile in Sector 5 Arena', () => {
  const { ctx, u32, u8 } = createMockCtx();
  const raycaster = new DoomRaycaster(ctx);
  const assets = getGameAssets();
  const arena = SECTORS[4];

  assert.equal(BOSS_SPRITE_SIZE, 128);
  assert.equal(assets.enemies.cyberdemon.walk0.length, BOSS_SPRITE_SIZE * BOSS_SPRITE_SIZE);
  assert.equal(assets.projectiles.rocket.length, 32 * 32);
  assert.equal(assets.banners.length, 2);
  assert.ok(assets.walls[6].length === 64 * 64);

  u32.fill(0xdeadbeef);
  raycaster.renderFrame(
    ctx,
    assets,
    arena.grid,
    arena.elevations,
    arena.ceilings,
    arena.width,
    arena.height,
    arena.floorTexId,
    arena.ceilingTint,
    arena.playerStart.x,
    arena.playerStart.y,
    0.6,
    arena.playerStart.angle,
    0,
    false,
    0,
    0,
    0,
    0,
    [
      {
        id: 1,
        active: true,
        kind: 'cyberdemon',
        x: 12.0,
        y: 12.5,
        z: 0,
        vx: 0,
        vy: 0,
        hp: 2600,
        maxHp: 2600,
        speed: 4.15,
        radius: 0.68,
        state: 'windup',
        stateTimer: 0.3,
        hitFlashTimer: 0,
        animPhase: 0,
        strafeDir: 1,
        attackCooldown: 0,
        hasAttackToken: true,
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
      },
    ],
    [],
    [
      {
        active: true,
        fromPlayer: false,
        kind: 'rocket',
        x: 12.0,
        y: 16.0,
        z: 0.85,
        vx: 0,
        vy: 10,
        vz: 0,
        damage: 14,
        radius: 0.22,
        life: 2,
      },
    ],
    [],
    4,
    0,
    0,
    0,
    false,
    true,
    1.0,
    0.45,
    false,
    (arena.banners ?? []).map((b) => ({ x: b.x, y: b.y, z: 0.6 }))
  );

  assert.equal(RENDER_W, 128);
  assert.equal(RENDER_H, 128);
  assert.equal(MAX_RENDER_DIST, 14);
  assert.equal(MAX_ONSCREEN_ENEMIES, 4);

  for (let i = 0; i < u32.length; i++) {
    assert.notEqual(u32[i], 0xdeadbeef);
    assert.equal(u8[i * 4 + 3], 255);
  }

  // Test central roofed tower view from outside, close-up, and jumping above roof top (Sector 2 Central Reactor)
  const s2 = SECTORS[1];
  for (const vp of [
    { x: 14.2, y: 18.5, z: 0.6, angle: 0 },
    { x: 14.5, y: 18.5, z: 2.5, angle: 0 }, // Above central structure roof top
  ]) {
    u32.fill(0xdeadbeef);
    raycaster.renderFrame(
      ctx,
      assets,
      s2.grid,
      s2.elevations,
      s2.ceilings,
      s2.width,
      s2.height,
      s2.floorTexId,
      s2.ceilingTint,
      vp.x,
      vp.y,
      vp.z,
      vp.angle,
      0,
      false,
      0,
      0,
      0,
      0,
      [],
      [],
      [],
      [],
      2,
      0,
      0,
      0,
      false,
      true,
      1.0
    );
    for (let i = 0; i < u32.length; i++) {
      assert.notEqual(u32[i], 0xdeadbeef);
      assert.equal(u8[i * 4 + 3], 255);
    }
  }
});

test('Debug Mode Labrys plasma mini-axe has dark purple handle, enlarged glowing blue plasma tips on right, and blue 70-degree slash', () => {
  const assets = getGameAssets();
  for (const pose of ['idle', 'fire'] as const) {
    const sprite = assets.debugAxe[pose];
    assert.equal(sprite.length, WEAPON_W * WEAPON_H);
    let leftPixels = 0;
    let purpleHandlePixels = 0;
    let bluePlasmaPixels = 0;
    for (let y = 0; y < WEAPON_H; y++) {
      for (let x = 0; x < WEAPON_W; x++) {
        const c = sprite[y * WEAPON_W + x];
        if (c === 0) continue;
        if (x < WEAPON_W * 0.4) leftPixels++;
        const r = c & 255;
        const g = (c >> 8) & 255;
        const b = (c >> 16) & 255;
        if (b > r && r > g + 8 && b >= 60) purpleHandlePixels++;
        if (b >= 220 && g >= 140 && b > r) bluePlasmaPixels++;
      }
    }
    assert.equal(leftPixels, 0, `Debug mini-axe (${pose}) must have zero left-side pixels`);
    assert.ok(purpleHandlePixels >= 16, `Expected purple handle pixels in ${pose}, got ${purpleHandlePixels}`);
    assert.ok(bluePlasmaPixels >= 95, `Expected enlarged Labrys plasma blade pixels (>=95) in ${pose}, got ${bluePlasmaPixels}`);
    let rightEdgeClipped = 0;
    for (let y = 0; y < WEAPON_H; y++) {
      if (sprite[y * WEAPON_W + (WEAPON_W - 1)] !== 0) rightEdgeClipped++;
    }
    assert.equal(rightEdgeClipped, 0, `Debug mini-axe (${pose}) right blade tip must not clip at right edge`);
  }

  const { ctx, u8 } = createMockCtx();
  const raycaster = new DoomRaycaster(ctx);
  const s1 = SECTORS[0];
  raycaster.renderFrame(
    ctx,
    assets,
    s1.grid,
    s1.elevations,
    s1.ceilings,
    s1.width,
    s1.height,
    s1.floorTexId,
    s1.ceilingTint,
    2.5,
    22.8,
    0,
    0,
    0,
    true,
    0,
    0,
    0,
    0,
    [],
    [],
    [],
    [],
    0,
    0,
    0,
    0,
    true,
    true,
    1.0,
    0.5,
    true
  );

  let blueSlashPixels = 0;
  for (let py = 22; py <= 106; py++) {
    for (let px = 38; px <= 90; px++) {
      const idx = (py * RENDER_W + px) * 4;
      const r = u8[idx];
      const g = u8[idx + 1];
      const b = u8[idx + 2];
      if (b >= 220 && g >= 170 && b > r) {
        blueSlashPixels++;
      }
    }
  }
  assert.ok(blueSlashPixels >= 85, `Expected >=85 bright blue plasma slash pixels, got ${blueSlashPixels}`);
});

test('Awning roofs (techo de toldo) render finished textures with zero fallback sky/ground leaks across all sectors & heights', () => {
  const { ctx, u32 } = createMockCtx();
  const raycaster = new DoomRaycaster(ctx);
  const assets = getGameAssets();

  assert.equal(assets.awningFascia.length, 64 * 64);
  assert.equal(assets.awningRoof.length, 32 * 32);
  assert.equal(assets.awningUnder.length, 32 * 32);

  for (const s of SECTORS) {
    const skyR = s.ceilingTint & 255;
    const skyG = (s.ceilingTint >> 8) & 255;
    const skyB = (s.ceilingTint >> 16) & 255;
    const skyFallbackCol = ((255 << 24) | (((skyB * 0.64) & 255) << 16) | (((skyG * 0.56) & 255) << 8) | ((skyR * 0.52) & 255)) >>> 0;

    for (let y = 3; y < s.height - 3; y += 6) {
      for (let x = 3; x < s.width - 3; x += 6) {
        if (s.grid[y * s.width + x] > 0) continue;
        const baseZ = s.elevations[y * s.width + x];
        for (const zOff of [0, 1.5, 2.8]) {
          for (let a = 0; a < 4; a++) {
            const ang = (a * Math.PI) / 2 + 0.35;
            raycaster.renderFrame(
              ctx,
              assets,
              s.grid,
              s.elevations,
              s.ceilings,
              s.width,
              s.height,
              s.floorTexId,
              s.ceilingTint,
              x + 0.5,
              y + 0.5,
              baseZ + zOff,
              ang,
              0,
              true,
              0,
              0,
              0,
              0,
              [],
              [],
              [],
              [],
              2,
              0,
              0,
              0,
              false,
              true,
              1.0
            );
            const db = (raycaster as unknown as { depthBuf: Float32Array }).depthBuf;
            for (let row = 0; row < RENDER_H; row++) {
              for (let col = 0; col < RENDER_W; col++) {
                const i = row * RENDER_W + col;
                if (row <= 64) {
                  assert.notEqual(
                    u32[i] >>> 0,
                    skyFallbackCol,
                    `Sky fallback pixel leaked in Sector ${s.id} at (${x + 0.5}, ${y + 0.5}, z=${baseZ + zOff})`
                  );
                } else {
                  assert.ok(
                    db[i] < 1e8,
                    `Unsealed sub-horizon pixel in Sector ${s.id} at (${x + 0.5}, ${y + 0.5}, z=${baseZ + zOff})`
                  );
                }
              }
            }
          }
        }
      }
    }
  }

  // Verify crimson awning stripes render visibly on Sector 1 West Armory from courtyard (ground) AND Sector 2 roof from above
  const s1 = SECTORS[0];
  raycaster.renderFrame(ctx, assets, s1.grid, s1.elevations, s1.ceilings, s1.width, s1.height, s1.floorTexId, s1.ceilingTint, 12.5, 18.0, 0.3, Math.PI, 0, true, 0,0,0,0, [],[],[],[], 2, 0,0,0, false, false, 1.0);
  let groundAwningCrimson = 0;
  for (let i = 0; i < RENDER_W * 64; i++) {
    const r = u32[i] & 255, g = (u32[i] >> 8) & 255, b = (u32[i] >> 16) & 255;
    if (r > 105 && g < 55 && b < 55) groundAwningCrimson++;
  }
  assert.ok(groundAwningCrimson >= 20, `Expected crimson awning valance pixels from ground view, got ${groundAwningCrimson}`);

  const s2 = SECTORS[1];
  raycaster.renderFrame(ctx, assets, s2.grid, s2.elevations, s2.ceilings, s2.width, s2.height, s2.floorTexId, s2.ceilingTint, 11.5, 18.0, 2.9, 0, 0, true, 0,0,0,0, [],[],[],[], 2, 0,0,0, false, false, 1.0);
  let topAwningCrimson = 0;
  for (let i = 64 * RENDER_W; i < u32.length; i++) {
    const r = u32[i] & 255, g = (u32[i] >> 8) & 255, b = (u32[i] >> 16) & 255;
    if (r > 90 && g < 45 && b < 45) topAwningCrimson++;
  }
  assert.ok(topAwningCrimson >= 20, `Expected corrugated crimson awning roof pixels from above, got ${topAwningCrimson}`);

  // Verify angled courtyard view under Sector 1 West Armory awning renders textured soffit (no pitch-black void)
  raycaster.renderFrame(ctx, assets, s1.grid, s1.elevations, s1.ceilings, s1.width, s1.height, s1.floorTexId, s1.ceilingTint, 12.2, 20.5, 0.3, -2.35, 0, true, 0,0,0,0, [],[],[],[], 2, 0,0,0, false, false, 1.0);
  let litSoffitPixels = 0;
  for (let i = 0; i < RENDER_W * 64; i++) {
    const r = u32[i] & 255, g = (u32[i] >> 8) & 255, b = (u32[i] >> 16) & 255;
    if (r >= 55 && g >= 45 && b >= 40) litSoffitPixels++;
  }
  assert.ok(litSoffitPixels >= 120, `Expected brightly lit awning soffit/sky pixels from angled view, got ${litSoffitPixels}`);

  // Verify taller North Command Deck awning fascia continues visibly behind shorter 1.75 outer cliff wall (x=22..26, y=11)
  raycaster.prewarmSectorCaches(s1.ceilingTint, s1.ceilings, s1.grid, s1.width, s1.height);
  raycaster.renderFrame(ctx, assets, s1.grid, s1.elevations, s1.ceilings, s1.width, s1.height, s1.floorTexId, s1.ceilingTint, 23.5, 18.0, 0.3, -Math.PI / 2, 0, true, 0,0,0,0, [],[],[],[], 2, 0,0,0, false, false, 1.0);
  let awningBehindWallCrimson = 0;
  for (let y = 20; y < 56; y++) {
    for (let x = 44; x <= 84; x++) {
      const px = u32[y * RENDER_W + x];
      const r = px & 255, g = (px >> 8) & 255, b = (px >> 16) & 255;
      if (r > 95 && g < 55 && b < 55) awningBehindWallCrimson++;
    }
  }
  assert.ok(
    awningBehindWallCrimson >= 25,
    `Expected roof awning fascia behind shorter 1.75 wall to stay visible (got ${awningBehindWallCrimson})`
  );

  // Verify deep doorway view (exceeding MAX_RENDER_DIST=14 inside roofed hall) does NOT leak outdoor blue sky pixels
  raycaster.renderFrame(ctx, assets, s1.grid, s1.elevations, s1.ceilings, s1.width, s1.height, s1.floorTexId, s1.ceilingTint, 18.0, 22.5, 0.3, -Math.PI / 2, 0, true, 0,0,0,0, [],[],[],[], 2, 0,0,0, false, false, 1.0);
  for (let y = 50; y <= 63; y++) {
    const px = u32[y * RENDER_W + 64];
    const r = px & 255, g = (px >> 8) & 255, b = (px >> 16) & 255;
    assert.ok(
      b < 95 && r < 95 && g < 95,
      `Outdoor sky leaked inside deep roofed doorway at row ${y}: rgb(${r},${g},${b})`
    );
  }
});

test('Succubus Easter egg upgrades raycaster cleanly to 256x256 with 256x256 sprite, shield aura, and Red Plasma Sword', () => {
  const W256 = 256;
  const H256 = 256;
  const buf = new Uint8ClampedArray(W256 * H256 * 4);
  let lastImg: ImageData | null = null;
  const ctx = {
    createImageData: (cw: number, ch: number) => {
      const b = new Uint8ClampedArray(cw * ch * 4);
      return { data: b, width: cw, height: ch } as unknown as ImageData;
    },
    putImageData: (img: ImageData) => {
      lastImg = img;
      buf.set(img.data);
    },
  } as unknown as CanvasRenderingContext2D;

  const raycaster = new DoomRaycaster(ctx);
  raycaster.setResolution(ctx, W256, H256);
  const assets = getGameAssets();
  const arena = SECTORS[4];

  assert.equal(SUCCUBUS_SPRITE_SIZE, 256);
  assert.equal(assets.enemies.succubus.walk0.length, 256 * 256);
  assert.equal(assets.projectiles.heart_orb.length, 32 * 32);

  raycaster.renderFrame(
    ctx,
    assets,
    arena.grid,
    arena.elevations,
    arena.ceilings,
    arena.width,
    arena.height,
    arena.floorTexId,
    arena.ceilingTint,
    arena.playerStart.x,
    arena.playerStart.y,
    0.6,
    arena.playerStart.angle,
    0,
    false,
    0,
    0,
    0,
    0,
    [
      {
        id: 1,
        active: true,
        kind: 'succubus',
        x: 12.0,
        y: 12.5,
        z: 0,
        vx: 0,
        vy: 0,
        hp: 3800,
        maxHp: 3800,
        speed: 4.75,
        radius: 0.62,
        state: 'windup',
        stateTimer: 0.3,
        hitFlashTimer: 0,
        animPhase: 0,
        strafeDir: 1,
        attackCooldown: 0,
        hasAttackToken: true,
        koTimer: 0,
        corpse: false,
        steerX: 0,
        steerY: 0,
        cachedSight: false,
        shieldHp: 320,
        shieldMaxHp: 320,
        shieldTimer: 4.0,
        shieldCooldown: 0,
        shieldPhaseCount: 1,
        attackPattern: 2,
      },
    ],
    [],
    [
      {
        active: true,
        fromPlayer: false,
        kind: 'heart_orb',
        x: 12.0,
        y: 16.0,
        z: 0.85,
        vx: 0,
        vy: 10,
        vz: 0,
        damage: 15,
        radius: 0.22,
        life: 2,
      },
    ],
    [],
    5,
    0,
    0,
    0,
    true,
    true,
    1.0,
    0.5,
    false,
    [],
    false,
    2
  );

  assert.ok(lastImg !== null);
  assert.equal((lastImg as ImageData).width, 256);
  assert.equal((lastImg as ImageData).height, 256);
  for (let i = 3; i < buf.length; i += 4) {
    assert.equal(buf[i], 255);
  }

  // Exact pixel-art walk0 with 6-frame flight/wing-flapping strides, spread-leg & joined-hand attack poses, shield, and corpse
  const succPoses = [
    assets.enemies.succubus.walk0,
    assets.succubusStates.flapMid,
    assets.enemies.succubus.walk1,
    assets.succubusStates.flapDown,
    assets.succubusStates.walk2,
    assets.succubusStates.flapUp,
    assets.succubusStates.attackFan,
    assets.succubusStates.attackPincer,
    assets.succubusStates.attackRadial,
    assets.succubusStates.shieldPose,
    assets.enemies.succubus.corpse,
  ];
  for (let i = 0; i < succPoses.length; i++) {
    assert.equal(succPoses[i].length, 256 * 256);
    for (let j = i + 1; j < succPoses.length; j++) {
      let diff = 0;
      for (let p = 0; p < succPoses[i].length; p += 16) {
        if (succPoses[i][p] !== succPoses[j][p]) {
          diff++;
          break;
        }
      }
      assert.ok(diff > 0, `Succubus wing/limb pose ${i} and pose ${j} must be distinct`);
    }
  }

  // Verify attack poses spread both legs wide apart and bring both hands together at center torso
  for (const atkPose of [assets.succubusStates.attackFan, assets.succubusStates.attackPincer, assets.succubusStates.attackRadial]) {
    let wideLeftBootPx = 0;
    let wideRightBootPx = 0;
    let centerGapEmpty = 0;
    let centerGapTotal = 0;
    for (let y = 196; y < 236; y++) {
      for (let x = 76; x <= 104; x++) {
        if (atkPose[y * 256 + x] !== 0) wideLeftBootPx++;
      }
      for (let x = 152; x <= 180; x++) {
        if (atkPose[y * 256 + x] !== 0) wideRightBootPx++;
      }
      for (let x = 122; x <= 134; x++) {
        centerGapTotal++;
        if (atkPose[y * 256 + x] === 0) centerGapEmpty++;
      }
    }
    assert.ok(wideLeftBootPx >= 24, `Expected wide-spread left leg pixels (>=24), got ${wideLeftBootPx}`);
    assert.ok(wideRightBootPx >= 24, `Expected wide-spread right leg pixels (>=24), got ${wideRightBootPx}`);
    assert.ok(centerGapEmpty / centerGapTotal >= 0.9, 'Expected open gap between spread legs at center');

    // Glowing pink/magenta energy channeled where both hands meet at center (x=120..136, y=104..144)
    let joinedHandEnergyPx = 0;
    for (let y = 104; y <= 144; y++) {
      for (let x = 120; x <= 136; x++) {
        const c = atkPose[y * 256 + x];
        if (c === 0) continue;
        const r = c & 255;
        const b = (c >> 16) & 255;
        if (r >= 220 && b >= 120) joinedHandEnergyPx++;
      }
    }
    assert.ok(joinedHandEnergyPx >= 16, `Expected joined-hand energy pixels at center torso (>=16), got ${joinedHandEnergyPx}`);
  }

  // Thicker Red Plasma Sword blade check (right side only, broad crimson plasma surface)
  let swordPlasmaPixels = 0;
  const swordIdle = assets.weapons[5].idle;
  for (let p = 0; p < swordIdle.length; p++) {
    const c = swordIdle[p];
    if (c === 0) continue;
    const r = c & 255;
    const g = (c >> 8) & 255;
    const b = (c >> 16) & 255;
    if (r >= 200 && g <= 230 && b <= 220 && r > b) swordPlasmaPixels++;
  }
  assert.ok(swordPlasmaPixels >= 240, `Expected thicker Red Plasma Sword blade (>=240 px), got ${swordPlasmaPixels}`);
});

test('DLC Cliche Survivor renders glowing crimson pentagrams onto Sector 5 arena floor', () => {
  const { ctx, u32 } = createMockCtx();
  const raycaster = new DoomRaycaster(ctx);
  const assets = getGameAssets();
  const arena = SECTORS[4];
  const pg0 = CLICHE_PENTAGRAMS[0];

  assert.equal(assets.pentagramFloor.length, 32 * 32);

  // Stand 3 tiles west of the primary pentagram looking directly across it
  raycaster.renderFrame(
    ctx,
    assets,
    arena.grid,
    arena.elevations,
    arena.ceilings,
    arena.width,
    arena.height,
    arena.floorTexId,
    arena.ceilingTint,
    pg0.x - 3.0,
    pg0.y,
    0,
    0,
    0,
    false,
    0,
    0,
    0,
    0,
    [],
    [],
    [],
    [],
    5,
    0,
    0,
    0,
    false,
    false,
    1.0,
    0.4,
    false,
    [],
    false,
    0,
    CLICHE_PENTAGRAMS
  );

  let crimsonFloorPixels = 0;
  for (let i = 64 * RENDER_W; i < u32.length; i++) {
    const px = u32[i];
    const r = px & 255;
    const g = (px >> 8) & 255;
    const b = (px >> 16) & 255;
    if (r >= 135 && r > g * 2.0 && r > b * 2.0) {
      crimsonFloorPixels++;
    }
  }
  assert.ok(crimsonFloorPixels >= 15, `Expected crimson pentagram floor pixels (>=15), got ${crimsonFloorPixels}`);
});

test('Red Plasma Sword renders crisp axe-style 70-degree diagonal crimson slash at mid-screen', () => {
  const { ctx, u8 } = createMockCtx();
  const raycaster = new DoomRaycaster(ctx);
  const assets = getGameAssets();
  const s1 = SECTORS[0];

  raycaster.renderFrame(
    ctx,
    assets,
    s1.grid,
    s1.elevations,
    s1.ceilings,
    s1.width,
    s1.height,
    s1.floorTexId,
    s1.ceilingTint,
    2.5,
    22.8,
    0,
    0,
    0,
    true,
    0.3,
    0,
    0,
    0,
    [],
    [],
    [],
    [],
    5,
    -2,
    5,
    0,
    true,
    true,
    1.0,
    0.5,
    false,
    [],
    false,
    1,
    [],
    0
  );

  // Sample mid-screen along 70-degree diagonal slash (larger & noticeably wider than base axe)
  let redSlashPixels = 0;
  for (let py = 6; py <= 122; py++) {
    for (let px = 22; px <= 106; px++) {
      const idx = (py * RENDER_W + px) * 4;
      const r = u8[idx];
      const g = u8[idx + 1];
      const b = u8[idx + 2];
      if (r >= 170 && r > g * 2.2 && r > b * 2.2) {
        redSlashPixels++;
      }
    }
  }
  assert.ok(redSlashPixels >= 240, `Expected >=240 wide red slash pixels for enlarged sword slash, got ${redSlashPixels}`);
});

test('Hell Arena renders volcanic magma floor, smoky crimson sky, obsidian walls, and Helllord 256x256 animated poses', () => {
  const W256 = 256;
  const H256 = 256;
  const buf = new Uint8ClampedArray(W256 * H256 * 4);
  const ctx = {
    createImageData: (cw: number, ch: number) => {
      const b = new Uint8ClampedArray(cw * ch * 4);
      return { data: b, width: cw, height: ch } as unknown as ImageData;
    },
    putImageData: (img: ImageData) => {
      buf.set(img.data);
    },
  } as unknown as CanvasRenderingContext2D;

  const raycaster = new DoomRaycaster(ctx);
  raycaster.setResolution(ctx, W256, H256);
  const assets = getGameAssets();
  const hell = HELL_ARENA_SECTOR;

  assert.equal(HELLLORD_SPRITE_SIZE, 256);
  assert.equal(assets.hellFloor.length, 32 * 32);
  assert.equal(assets.walls[7].length, 64 * 64);
  assert.equal(assets.walls[8].length, 64 * 64);

  const hellPoses = [
    assets.enemies.helllord.walk0,
    assets.enemies.helllord.walk1,
    assets.helllordStates.attackFireball,
    assets.helllordStates.attackClaw,
    assets.helllordStates.attackInfernal,
    assets.enemies.helllord.corpse,
  ];
  for (let i = 0; i < hellPoses.length; i++) {
    assert.equal(hellPoses[i].length, 256 * 256);
    for (let j = i + 1; j < hellPoses.length; j++) {
      let diff = 0;
      for (let p = 0; p < hellPoses[i].length; p += 16) {
        if (hellPoses[i][p] !== hellPoses[j][p]) {
          diff++;
          break;
        }
      }
      assert.ok(diff > 0, `Helllord pose ${i} and pose ${j} must be visually distinct`);
    }
  }

  raycaster.prewarmSectorCaches(hell.ceilingTint, hell.ceilings, hell.grid, hell.width, hell.height, hell.floorTexId);
  raycaster.renderFrame(
    ctx,
    assets,
    hell.grid,
    hell.elevations,
    hell.ceilings,
    hell.width,
    hell.height,
    hell.floorTexId,
    hell.ceilingTint,
    17.0,
    19.0,
    0,
    -Math.PI / 2,
    0,
    false,
    0,
    0,
    0,
    0,
    [
      {
        id: 900,
        active: true,
        kind: 'helllord',
        x: 17.0,
        y: 11.5,
        z: 0.42,
        vx: 0,
        vy: 0,
        hp: 4200,
        maxHp: 4200,
        speed: 4.85,
        radius: 0.72,
        state: 'windup',
        stateTimer: 0.25,
        hitFlashTimer: 0,
        animPhase: 1.2,
        strafeDir: 1,
        attackCooldown: 0,
        hasAttackToken: true,
        koTimer: 0,
        corpse: false,
        steerX: 0,
        steerY: 0,
        cachedSight: true,
        shieldHp: 0,
        shieldMaxHp: 0,
        shieldTimer: 0,
        shieldCooldown: 0,
        shieldPhaseCount: 0,
        attackPattern: 1,
      },
    ],
    [],
    [],
    [],
    0,
    0,
    0,
    0,
    true,
    true,
    1.0,
    0.5,
    false,
    [],
    false,
    0,
    CLICHE_PENTAGRAMS,
    0,
    true
  );

  let warmSkyPixels = 0;
  for (let i = 0; i < (H256 >> 1) * W256; i++) {
    const r = buf[i * 4];
    const b = buf[i * 4 + 2];
    if (r > b + 20) warmSkyPixels++;
  }
  assert.ok(warmSkyPixels >= 1000, `Expected smoky crimson Hell sky pixels, got ${warmSkyPixels}`);

  let bluePlasmaSlashPixels = 0;
  for (let py = 44; py <= 212; py++) {
    for (let px = 76; px <= 180; px++) {
      const idx = (py * W256 + px) * 4;
      const r = buf[idx];
      const g = buf[idx + 1];
      const b = buf[idx + 2];
      if (b >= 220 && g >= 170 && b > r) bluePlasmaSlashPixels++;
    }
  }
  assert.ok(bluePlasmaSlashPixels >= 200, `Expected Round 10 Plasma Axe blue slash pixels without debugMode, got ${bluePlasmaSlashPixels}`);
});

test('V2 Boss builds distinct 256x256 wing-flapping and attack sprites and renders crisply at 160x160', () => {
  const W160 = 160;
  const H160 = 160;
  const buf = new Uint8ClampedArray(W160 * H160 * 4);
  const ctx = {
    createImageData: (cw: number, ch: number) => {
      const b = new Uint8ClampedArray(cw * ch * 4);
      return { data: b, width: cw, height: ch } as unknown as ImageData;
    },
    putImageData: (img: ImageData) => {
      buf.set(img.data);
    },
  } as unknown as CanvasRenderingContext2D;

  const raycaster = new DoomRaycaster(ctx);
  raycaster.setResolution(ctx, W160, H160);
  const assets = getGameAssets();
  const arena = SECTORS[4];

  assert.equal(V2_SPRITE_SIZE, 256);
  const v2Poses = [
    assets.enemies.v2.walk0,
    assets.v2States.flapUp,
    assets.enemies.v2.walk1,
    assets.v2States.flapDown,
    assets.v2States.attackShotgun,
    assets.v2States.attackDash,
    assets.v2States.attackOrb,
    assets.enemies.v2.corpse,
  ];
  for (let i = 0; i < v2Poses.length; i++) {
    assert.equal(v2Poses[i].length, 256 * 256);
    for (let j = i + 1; j < v2Poses.length; j++) {
      let diff = 0;
      for (let p = 0; p < v2Poses[i].length; p += 16) {
        if (v2Poses[i][p] !== v2Poses[j][p]) {
          diff++;
          break;
        }
      }
      assert.ok(diff > 0, `V2 pose ${i} and pose ${j} must be visually distinct`);
    }
  }

  raycaster.prewarmSectorCaches(arena.ceilingTint, arena.ceilings, arena.grid, arena.width, arena.height, arena.floorTexId);
  raycaster.renderFrame(
    ctx,
    assets,
    arena.grid,
    arena.elevations,
    arena.ceilings,
    arena.width,
    arena.height,
    arena.floorTexId,
    arena.ceilingTint,
    17.0,
    14.5,
    0,
    -Math.PI / 2,
    0,
    false,
    0,
    0,
    0,
    0,
    [
      {
        id: 955,
        active: true,
        kind: 'v2',
        x: 17.0,
        y: 10.5,
        z: 0.45,
        vx: 0,
        vy: 0,
        hp: 6200,
        maxHp: 6200,
        speed: 6.85,
        radius: 0.64,
        state: 'chase',
        stateTimer: 0.3,
        hitFlashTimer: 0,
        animPhase: 1.1,
        strafeDir: 1,
        attackCooldown: 0,
        hasAttackToken: false,
        koTimer: 0,
        corpse: false,
        steerX: 0,
        steerY: 0,
        cachedSight: true,
        shieldHp: 0,
        shieldMaxHp: 0,
        shieldTimer: 0,
        shieldCooldown: 0,
        shieldPhaseCount: 0,
        attackPattern: 0,
      },
    ],
    [],
    [],
    [],
    2,
    0,
    0,
    0,
    false,
    false,
    1.0,
    0.5,
    false,
    [],
    false,
    0,
    CLICHE_PENTAGRAMS,
    0,
    true
  );

  // Check golden wing & crimson armor pixels rendered on screen
  let v2GoldenWingPixels = 0;
  let v2CrimsonArmorPixels = 0;
  for (let i = 0; i < W160 * H160; i++) {
    const r = buf[i * 4];
    const g = buf[i * 4 + 1];
    const b = buf[i * 4 + 2];
    if (r >= 150 && g >= 100 && b < 75 && r >= g) v2GoldenWingPixels++;
    if (r >= 95 && r > g * 2.0 && r > b * 2.0) v2CrimsonArmorPixels++;
  }
  assert.ok(v2GoldenWingPixels >= 24, `Expected V2 golden wing pixels (>=24), got ${v2GoldenWingPixels}`);
  assert.ok(v2CrimsonArmorPixels >= 24, `Expected V2 crimson armor pixels (>=24), got ${v2CrimsonArmorPixels}`);
});

test('Jojo viewmodels show both photo Finger Gun hands with celeste oscuro nail auras, reload animation, and nail_ray projectile', () => {
  const assets = getGameAssets();
  const unpack = (col: number) => ({
    r: col & 255,
    g: (col >> 8) & 255,
    b: (col >> 16) & 255,
    a: (col >>> 24) & 255,
  });

  // Verify split left and right Finger Gun hands contain natural skin tones and glowing celeste-oscuro nail aura
  const countSkinAndBlue = (buf: Uint32Array) => {
    let opaque = 0;
    let skinPx = 0;
    let blueAuraPx = 0;
    for (let i = 0; i < buf.length; i++) {
      const col = buf[i];
      if (col === 0) continue;
      opaque++;
      const { r, g, b } = unpack(col);
      if (r >= 130 && g >= 85 && b >= 65 && r > g && g > b) skinPx++;
      if (b >= 135 && g >= 55 && b > r * 1.5) blueAuraPx++;
    }
    return { opaque, skinPx, blueAuraPx };
  };

  assert.equal(assets.jojoHands.leftIdle.length, JOJO_HAND_W * JOJO_HAND_H);
  assert.equal(assets.jojoHands.rightIdle.length, JOJO_HAND_W * JOJO_HAND_H);

  const leftStats = countSkinAndBlue(assets.jojoHands.leftIdle);
  const rightStats = countSkinAndBlue(assets.jojoHands.rightIdle);
  assert.ok(leftStats.opaque > 500 && leftStats.skinPx > 350, `Expected natural left hand pixels, got ${JSON.stringify(leftStats)}`);
  assert.ok(rightStats.opaque > 500 && rightStats.skinPx > 350, `Expected natural right hand pixels, got ${JSON.stringify(rightStats)}`);
  assert.ok(leftStats.blueAuraPx >= 12, `Expected glowing celeste oscuro nail aura on left hand, got ${leftStats.blueAuraPx}`);
  assert.ok(rightStats.blueAuraPx >= 12, `Expected glowing celeste oscuro nail aura on right hand, got ${rightStats.blueAuraPx}`);

  // Verify firing frames differ from idle frames on each hand independently
  let leftFireDiff = 0;
  let rightFireDiff = 0;
  for (let i = 0; i < assets.jojoHands.leftIdle.length; i++) {
    if (assets.jojoHands.leftFire[i] !== assets.jojoHands.leftIdle[i]) leftFireDiff++;
    if (assets.jojoHands.rightFire[i] !== assets.jojoHands.rightIdle[i]) rightFireDiff++;
  }
  assert.ok(leftFireDiff >= 35, `Expected left hand firing snap + ray burst diff, got ${leftFireDiff}`);
  assert.ok(rightFireDiff >= 35, `Expected right hand firing snap + ray burst diff, got ${rightFireDiff}`);

  // Verify raycaster renders BOTH photo hands on lower corners + nail_ray projectile + live nail aura
  const { ctx, u8 } = createMockCtx(RENDER_W, RENDER_H);
  const raycaster = new DoomRaycaster(ctx);
  const s1 = SECTORS[0];
  raycaster.renderFrame(
    ctx,
    assets,
    s1.grid,
    s1.elevations,
    s1.ceilings,
    s1.width,
    s1.height,
    s1.floorTexId,
    s1.ceilingTint,
    4.5,
    22.5,
    0,
    0,
    0,
    false,
    0,
    0,
    0,
    0,
    [],
    [],
    [
      {
        active: true,
        fromPlayer: true,
        x: 6.5,
        y: 22.5,
        z: 0.45,
        vx: 10,
        vy: 0,
        vz: 0,
        damage: 275,
        radius: 0.25,
        kind: 'nail_ray',
        life: 1.5,
      },
    ],
    [],
    1 as WeaponId,
    0,
    0,
    0,
    true,
    true,
    1.0,
    0,
    false,
    [],
    false,
    0,
    undefined,
    0,
    false,
    true,
    0,
    false,
    0,
    0.5
  );

  let screenLeftSkin = 0;
  let screenRightSkin = 0;
  let screenLeftBlue = 0;
  let screenRightBlue = 0;
  for (let y = Math.floor(RENDER_H * 0.45); y < RENDER_H; y++) {
    for (let x = 0; x < RENDER_W; x++) {
      const idx = (y * RENDER_W + x) * 4;
      const r = u8[idx];
      const g = u8[idx + 1];
      const b = u8[idx + 2];
      const isSkin = r >= 130 && g >= 85 && b >= 65 && r > g && g > b;
      const isBlue = b >= 130 && g >= 45 && b > r * 1.45;
      if (x < RENDER_W * 0.45) {
        if (isSkin) screenLeftSkin++;
        if (isBlue) screenLeftBlue++;
      }
      if (x >= RENDER_W * 0.55) {
        if (isSkin) screenRightSkin++;
        if (isBlue) screenRightBlue++;
      }
    }
  }
  assert.ok(screenLeftSkin >= 150, `Expected left photo hand rendered on screen, got ${screenLeftSkin} skin px`);
  assert.ok(screenRightSkin >= 150, `Expected right photo hand rendered on screen, got ${screenRightSkin} skin px`);
  assert.ok(screenLeftBlue >= 8, `Expected left hand celeste oscuro nail aura on screen, got ${screenLeftBlue}`);
  assert.ok(screenRightBlue >= 8, `Expected right hand celeste oscuro nail aura on screen, got ${screenRightBlue}`);

  // Verify reload dip animation shifts hands downward relative to idle
  const bufIdle = new Uint8ClampedArray(u8);
  raycaster.renderFrame(
    ctx,
    assets,
    s1.grid,
    s1.elevations,
    s1.ceilings,
    s1.width,
    s1.height,
    s1.floorTexId,
    s1.ceilingTint,
    4.5,
    22.5,
    0,
    0,
    0,
    false,
    0,
    0,
    0,
    0,
    [],
    [],
    [],
    [],
    1 as WeaponId,
    0,
    0,
    0,
    false,
    true,
    1.0,
    0,
    false,
    [],
    false,
    0,
    undefined,
    0,
    false,
    true,
    1,
    true,
    0.5,
    0
  );
  let reloadFrameDiff = 0;
  for (let i = 0; i < u8.length; i += 4) {
    if (u8[i] !== bufIdle[i] || u8[i + 1] !== bufIdle[i + 1] || u8[i + 2] !== bufIdle[i + 2]) {
      reloadFrameDiff++;
    }
  }
  assert.ok(reloadFrameDiff > 250, `Expected reload dip animation to visibly animate both hands, got ${reloadFrameDiff} diff px`);
});




