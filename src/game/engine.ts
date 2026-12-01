import {
  applyDamageWithArmor,
  applyDamageWithShield,
  canBlockProjectile,
  computeJojoNailDamage,
  computeMeleeSlashDamage,
  computePredictiveAimAngle,
  computeV2TeleportSpot,
  ensureFreePosition,
  findAutoAimTarget,
  getGroundElevation,
  getRoofTopHeight,
  hasLineOfSight,
  JOJO_CLIP_SIZE,
  JOJO_PROJECTILE_SPEED,
  JOJO_RELOAD_SECONDS,
  JOJO_SHOT_COOLDOWN,
  matchSecretCheatCode,
  MAX_ACTIVE_WORLD_DIST,
  MAX_ATTACK_TOKENS,
  MAX_ENEMY_PROJECTILES,
  moveWithWallSlide,
  normalizeAngle,
  resolveWeaponFireInput,
  SecretCheatAction,
  shouldRevealListaEasterEgg,
  stepAimDeviation,
  stepSharedHiveBrain,
  stepSuccubusShield,
  stepUltrakillPhysics,
  tryDeflectProjectile,
  UltrakillMoveState,
  WEAPON_SPECS,
} from './aimAssist';
import { audio } from './audio';
import {
  addUncappedAmmo,
  applyAllBoostersToModifiers,
  applyBoosterToModifiers,
  buildClicheWave,
  CLICHE_PENTAGRAMS,
  collectBoosterAmmoGain,
  createDefaultDlcModifiers,
  DASH_IFRAME_DURATION,
  DASH_IFRAME_GUARD_COOLDOWN,
  extractBossHudList,
  generateBoosterChoices,
  getBossDamageMultiplier,
  getBossMaxHp,
  getClicheBossCooldownMultiplier,
  HELLLORD_MAX_HP,
  isClicheBoosterRound,
  isClicheFinalRound,
  isClicheHellRound,
  RARITY_META,
  shouldUnlockDebugOnBossKill,
  shouldUnlockPlasmaAxeOnRoundClear,
  shouldUnlockSuperArmor,
  V2_MAX_HP,
} from './dlcChicle';
import { HELL_ARENA_SECTOR, SECTORS } from './maps';
import { DoomRaycaster, MAX_RENDER_DIST } from './raycaster';
import { GameAssets, getGameAssets, packRgba } from './textures';
import {
  BoosterOption,
  DlcModifiers,
  Enemy,
  EnemyKind,
  GamePhase,
  HALF_FOV,
  HudSnapshot,
  Particle,
  Projectile,
  RENDER_H,
  RENDER_W,
  SectorDef,
  WeaponId,
  WorldBanner,
  WorldItem,
} from './types';

const MAX_PROJECTILES = 64;
const CYBER_FAN_ENRAGED = [-0.38, -0.19, 0, 0.19, 0.38];
const CYBER_FAN_NORMAL = [-0.32, -0.16, 0, 0.16, 0.32];
const CYBER_FAN_R15 = [-0.14, 0, 0.14];
const CYBER_FAN_ACCURATE = [-0.20, -0.10, 0, 0.10, 0.20];
const CYBER_LEAD_OFFSETS = [-0.1, 0, 0.1];
const CYBER_LEAD_ACCURATE = [-0.045, 0, 0.045];
const SUCCUBUS_FAN_NORMAL = [-0.4, -0.2, 0, 0.2, 0.4];
const SUCCUBUS_FAN_ENRAGED = [-0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48];
const SUCCUBUS_FAN_R15 = [-0.16, -0.08, 0, 0.08, 0.16];
const SUCCUBUS_FAN_ACCURATE = [-0.22, -0.11, 0, 0.11, 0.22];
const SUCCUBUS_PINCER_OFFSETS = [-0.12, 0.12];
const SUCCUBUS_PINCER_ACCURATE = [-0.045, 0.045];
const BARON_OFFSETS = [-0.16, 0, 0.16];

export class DoomGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private automapCanvas: HTMLCanvasElement | null = null;
  private automapCtx: CanvasRenderingContext2D | null = null;
  private automapCacheCanvas: HTMLCanvasElement | null = null;
  private automapCacheDirty = true;
  private raycaster: DoomRaycaster;
  private assets: GameAssets;
  private onHudUpdate: (hud: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private hudSyncTimer = 0;
  private automapSyncTimer = 0;
  private lastMapX = -999;
  private lastMapY = -999;
  private lastMapAngle = -999;
  private lastHudKey = '';

  private phase: GamePhase = 'title';
  private sectorIdx = 0;
  private sector: SectorDef = SECTORS[0];

  // Ultrakill-style 3D player movement state
  private moveState: UltrakillMoveState = {
    x: 4.5,
    y: 23.0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 1,
    dashDirY: 0,
    airJumpsLeft: 0,
  };
  private pAngle = 0;
  private hp = 100;
  private maxHp = 100;
  private armor = 50;
  private maxArmor = 100;
  private superArmor = false;
  private weapon: WeaponId = 2;
  private unlockedWeapons: [boolean, boolean, boolean, boolean, boolean, boolean] = [
    true,
    true,
    true,
    false,
    false,
    false,
  ];
  private ammo = { bullets: 60, shells: 24, cells: 0 };
  private weaponCooldown = 0;
  private weaponFireAnim = 0;
  private weaponRecoilY = 0;
  private dashSlashGraceTimer = 0;
  private slashWindowTimer = 0;
  private slashHitDone = false;
  private slashDashEmpowered = false;
  private walkDist = 0;
  private exitUnlocked = true; // Doom 1993 style: climb to summit lab exit switch!
  private dlcMode = false;
  private dlcRound = 0;
  private dlcMods: DlcModifiers = createDefaultDlcModifiers();
  private boosterChoices: BoosterOption[] = [];
  private activeBoosters: string[] = [];
  private dashIframeTimer = 0;
  private dashIframeGuardTimer = 0;
  private dashIframeFeedbackGuard = 0;

  // Feel & VFX
  private hitstopTimer = 0;
  private trauma = 0;
  private landingDip = 0;
  private muzzleFlash = 0;
  private hurtFlash = 0;
  private pickupFlash = 0;
  private faceMood: HudSnapshot['faceMood'] = 'normal';
  private faceMoodTimer = 0;
  private bannerText = '';
  private bannerTimer = 0;
  private deathBeatTimer = 0;

  // Auto-aim & Deviating Aim Bar
  private aimDeviationNorm = 0;
  private aimLocked = false;
  private lockedTargetAngle: number | null = null;
  private lockedTargetZ: number | null = null;

  // Pooled entities & Shared Socialist CPU Hive Brain state
  private enemies: Enemy[] = [];
  private bossEnemy: Enemy | null = null;
  private hiveCursor = 0;
  private frameParity = 0;
  private activeEnemyProjectiles = 0;
  private items: WorldItem[] = [];
  private banners: WorldBanner[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;

  // Input hub (held vs justPressed)
  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();
  private mouseDown = false;
  private mouseJustPressed = false;
  private pendingMouseDeltaX = 0;
  private pointerLocked = false;
  private pointerLockWarpIgnoreUntil = 0;
  private showAutomap = true;
  private titleTourTime = 0;
  private debugUnlocked = false;
  private debugMode = false;
  private godMode = false;
  private flyMode = false;
  private lustyMode = false;
  private v2Mode = false;
  private jojoMode = false;
  private jojoShotsLeft = JOJO_CLIP_SIZE;
  private jojoReloadTimer = 0;
  private jojoLastHand: 0 | 1 = 1;
  private usedRunCheats = false;
  private v2EasterEgg = false;
  private showCheatList = false;
  private cheatBuffer = '';
  private currentRenderRes = RENDER_W;
  private loadingProgress = 100;
  private loadingStage = '';
  private loadingRafId: number | null = null;
  private loadingToken = 0;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.canvas = canvas;
    this.canvas.width = RENDER_W;
    this.canvas.height = RENDER_H;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Could not initialize 2D context');
    this.ctx = ctx;
    this.assets = getGameAssets();
    this.raycaster = new DoomRaycaster(ctx);
    this.onHudUpdate = onHudUpdate;

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false,
        fromPlayer: false,
        kind: 'fireball',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        damage: 0,
        radius: 0.2,
        life: 0,
      });
    }

    try {
      if (typeof window !== 'undefined' && window.localStorage?.getItem('inferno160_debug_unlocked') === '1') {
        this.debugUnlocked = true;
      }
    } catch {
      // Ignore storage access errors
    }

    this.loadSector(0, true);
    this.bindEvents();
  }

  public startLoop() {
    if (this.rafId !== null) return;
    this.lastTimeMs = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);

      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.4) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      this.frameParity = (this.frameParity + 1) & 1;
      this.step(dt);
      this.render(now * 0.001, dt);

      if (this.phase === 'playing') {
        this.hudSyncTimer += dt;
        if (this.hudSyncTimer >= 0.08) {
          this.hudSyncTimer = 0;
          this.emitHud(false);
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy() {
    this.cancelPendingLoad();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    audio.stopMusic();
    this.unbindEvents();
  }

  private cancelPendingLoad() {
    this.loadingToken++;
    if (this.loadingRafId !== null) {
      cancelAnimationFrame(this.loadingRafId);
      this.loadingRafId = null;
    }
  }

  private beginSectorLoad(
    sectorIndex: number,
    opts: {
      isNewGame?: boolean;
      fromGesture?: boolean;
      preserveCheats?: boolean;
      healBonus?: number;
      startMusicAfter?: boolean;
      bannerOverride?: string;
      dlcArena?: boolean;
      dlcStartRound?: number;
    } = {}
  ) {
    this.cancelPendingLoad();
    const token = this.loadingToken;
    const targetIdx = Math.max(0, Math.min(SECTORS.length - 1, sectorIndex));

    this.clearInputs();
    audio.stopMusic();

    if (opts.isNewGame) {
      if (!opts.preserveCheats) {
        this.godMode = false;
        this.flyMode = false;
      }
      const keepSword = Boolean(opts.preserveCheats && this.unlockedWeapons[5]);
      this.hp = 100;
      this.superArmor = false;
      this.maxArmor = 100;
      this.armor = opts.preserveCheats && this.godMode ? 100 : 50;
      if (this.jojoMode) {
        this.weapon = 1;
        this.unlockedWeapons = [false, true, false, false, false, false];
        this.ammo = { bullets: 999, shells: 999, cells: 999 };
        this.jojoShotsLeft = JOJO_CLIP_SIZE;
        this.jojoReloadTimer = 0;
        this.jojoLastHand = 1;
      } else if (opts.dlcArena) {
        this.weapon = 2;
        this.unlockedWeapons = [true, true, true, true, true, false];
        this.ammo = { bullets: 140, shells: 44, cells: 70 };
      } else {
        this.weapon = targetIdx >= 2 ? 4 : 2;
        this.unlockedWeapons =
          targetIdx >= 2
            ? [true, true, true, true, true, keepSword]
            : [true, true, true, false, false, keepSword];
        this.ammo =
          targetIdx >= 2
            ? { bullets: 80, shells: 28, cells: 40 }
            : { bullets: 60, shells: 24, cells: 0 };
      }

    } else if (opts.healBonus) {
      this.hp = Math.min(this.maxHp, this.hp + opts.healBonus);
    }

    const startRound = opts.dlcArena ? Math.max(1, Math.min(50, Math.floor(opts.dlcStartRound ?? 1))) : 1;
    const targetSector = opts.dlcArena
      ? isClicheHellRound(startRound)
        ? HELL_ARENA_SECTOR
        : SECTORS[4]
      : SECTORS[targetIdx];
    this.sectorIdx = targetIdx;
    this.sector = targetSector;
    this.loadingProgress = 15;
    this.loadingStage = opts.dlcArena ? 'CARGANDO DLC CLICHE SURVIVOR...' : 'PREPARANDO SECTOR...';
    this.setPhase('loading');

    const scheduleStep = (fn: () => void) => {
      this.loadingRafId = requestAnimationFrame(() => {
        this.loadingRafId = null;
        if (token !== this.loadingToken) return;
        fn();
      });
    };

    scheduleStep(() => {
      this.assets = getGameAssets();
      for (let i = 0; i < this.projectiles.length; i++) this.projectiles[i].active = false;
      for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
      this.loadingProgress = 38;
      this.loadingStage = 'COMPILANDO TEXTURAS Y SPRITES';
      this.emitHud();

      scheduleStep(() => {
        this.raycaster.prewarmSectorCaches(
          this.sector.ceilingTint,
          this.sector.ceilings,
          this.sector.grid,
          this.sector.width,
          this.sector.height,
          this.sector.floorTexId
        );
        this.rebuildAutomapCache(8.5);
        this.loadingProgress = 68;
        this.loadingStage = 'BAKEANDO CIELO, TECHOS Y AUTOMAPA';
        this.emitHud();

        scheduleStep(() => {
          this.loadSector(targetIdx, false, targetSector);
          if (opts.dlcArena) {
            this.dlcRound = startRound;
            this.exitUnlocked = false;
            this.spawnDlcWave(startRound);
          }
          if (opts.bannerOverride) {
            this.bannerText = opts.bannerOverride;
            this.bannerTimer = 2.6;
          }
          this.loadingProgress = 90;
          this.loadingStage = 'VALIDANDO ENTIDADES Y COLISIONES';
          this.emitHud();

          scheduleStep(() => {
            this.syncRenderResolution();
            this.raycaster.renderFrame(
              this.ctx,
              this.assets,
              this.sector.grid,
              this.sector.elevations,
              this.sector.ceilings,
              this.sector.width,
              this.sector.height,
              this.sector.floorTexId,
              this.sector.ceilingTint,
              this.moveState.x,
              this.moveState.y,
              this.moveState.z,
              this.pAngle,
              0,
              this.exitUnlocked,
              0,
              0,
              0,
              0,
              this.enemies,
              this.items,
              this.projectiles,
              this.particles,
              this.weapon,
              0,
              0,
              0,
              false,
              true,
              performance.now() * 0.001,
              0,
              this.debugMode,
              this.banners,
              false,
              0,
              this.dlcMode ? CLICHE_PENTAGRAMS : [],
              0,
              this.dlcMods.plasmaAxe,
              this.jojoMode,
              this.jojoLastHand,
              this.jojoReloadTimer > 0,
              this.jojoReloadTimer > 0 ? 1 - this.jojoReloadTimer / JOJO_RELOAD_SECONDS : 0,
              this.weaponFireAnim > 0 ? Math.min(1, this.weaponFireAnim / 0.14) : 0
            );
            this.loadingProgress = 100;
            this.loadingStage = 'SECTOR LISTO';
            this.setPhase('playing');
            if (opts.startMusicAfter) {
              audio.startMusic();
            }
            if (opts.fromGesture) {
              this.requestCanvasLock();
            }
          });
        });
      });
    });
  }

  public startNewGame(sectorIndex = 0, fromGesture = true, preserveCheats = true) {
    if (fromGesture) {
      audio.unlock();
    }
    this.dlcMode = false;
    this.dlcRound = 0;
    this.v2EasterEgg = false;
    this.usedRunCheats = Boolean(
      this.debugMode || (preserveCheats && (this.godMode || this.flyMode || this.unlockedWeapons[5]))
    );
    this.dlcMods = createDefaultDlcModifiers();
    this.boosterChoices = [];
    this.activeBoosters = [];
    this.dashIframeTimer = 0;
    this.dashIframeGuardTimer = 0;
    this.dashIframeFeedbackGuard = 0;
    this.beginSectorLoad(sectorIndex, {
      isNewGame: true,
      fromGesture,
      preserveCheats,
      startMusicAfter: fromGesture,
    });
  }

  public startClicheDlc(fromGesture = true, preserveCheats = true, startRound = 1) {
    if (fromGesture) {
      audio.unlock();
    }
    const clampedRound = Math.max(1, Math.min(50, Math.floor(startRound)));
    this.dlcMode = true;
    this.dlcRound = clampedRound;
    this.debugMode = false;
    this.dlcMods = createDefaultDlcModifiers();
    this.boosterChoices = [];
    this.activeBoosters = [];
    this.dashIframeTimer = 0;
    this.dashIframeGuardTimer = 0;
    this.dashIframeFeedbackGuard = 0;
    this.beginSectorLoad(4, {
      isNewGame: true,
      fromGesture,
      preserveCheats,
      startMusicAfter: fromGesture,
      dlcArena: true,
      dlcStartRound: clampedRound,
    });
  }

  public pickBooster(index: number) {
    if (this.phase !== 'booster') return;
    const chosen = this.boosterChoices[index];
    if (!chosen) return;
    audio.unlock();
    const ammoGain = collectBoosterAmmoGain([chosen]);
    this.dlcMods = applyBoosterToModifiers(this.dlcMods, chosen);
    this.activeBoosters = [...this.activeBoosters, `${RARITY_META[chosen.rarity].label} · ${chosen.title}`];
    this.boosterChoices = [];
    this.hp = Math.min(this.maxHp, this.hp + 15);
    this.armor = Math.min(this.maxArmor, this.armor + (this.superArmor ? 20 : 10));
    this.ammo = this.jojoMode
      ? { bullets: 999, shells: 999, cells: 999 }
      : addUncappedAmmo(this.ammo, {
          bullets: 18 + ammoGain.bullets,
          shells: 6 + ammoGain.shells,
          cells: 10 + ammoGain.cells,
        });
    this.dlcRound += 1;
    this.spawnDlcWave(this.dlcRound);
    audio.playPickup();
    this.clearInputs();
    this.setPhase('playing');
    this.requestCanvasLock();
  }

  public pickAllBoosters() {
    if (this.phase !== 'booster' || this.boosterChoices.length === 0) return;
    audio.unlock();
    const ammoGain = collectBoosterAmmoGain(this.boosterChoices);
    this.dlcMods = applyAllBoostersToModifiers(this.dlcMods, this.boosterChoices);
    const pickedLabels = this.boosterChoices.map((opt) => `${RARITY_META[opt.rarity].label} · ${opt.title}`);
    this.activeBoosters = [...this.activeBoosters, ...pickedLabels];
    this.boosterChoices = [];
    this.hp = Math.min(this.maxHp, this.hp + 15);
    this.armor = Math.min(this.maxArmor, this.armor + (this.superArmor ? 20 : 10));
    this.ammo = this.jojoMode
      ? { bullets: 999, shells: 999, cells: 999 }
      : addUncappedAmmo(this.ammo, {
          bullets: 18 + ammoGain.bullets,
          shells: 6 + ammoGain.shells,
          cells: 10 + ammoGain.cells,
        });
    this.dlcRound += 1;
    this.spawnDlcWave(this.dlcRound);
    this.bannerText = `RONDA ${this.dlcRound} · ¡SECRETO ACTIVADO!`;
    this.bannerTimer = 2.6;
    audio.playDebugUnlock();
    this.clearInputs();
    this.setPhase('playing');
    this.requestCanvasLock();
  }

  private spawnDlcWave(round: number) {
    const desiredSector = isClicheHellRound(round) ? HELL_ARENA_SECTOR : SECTORS[4];
    if (this.sector !== desiredSector) {
      this.sector = desiredSector;
      this.raycaster.prewarmSectorCaches(
        this.sector.ceilingTint,
        this.sector.ceilings,
        this.sector.grid,
        this.sector.width,
        this.sector.height,
        this.sector.floorTexId
      );
      this.automapCacheDirty = true;
      this.lastMapX = -999;
      this.banners = (this.sector.banners ?? []).map((b) => ({
        x: b.x,
        y: b.y,
        z: getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, b.x, b.y),
      }));
    }
    if (shouldUnlockSuperArmor(this.dlcMode, round)) {
      if (!this.superArmor) {
        this.superArmor = true;
        this.maxArmor = 200;
        this.armor = 200;
      }
    }
    const wave = buildClicheWave(round, CLICHE_PENTAGRAMS);
    this.enemies = wave.spawns.map((sp, idx) => this.createEnemy(round * 100 + idx + 1, sp.kind, sp.x, sp.y));
    this.refreshActiveBoss();
    this.hiveCursor = 0;
    this.activeEnemyProjectiles = 0;
    this.exitUnlocked = false;
    // Refresh arena pickups between waves so endless play never deadlocks on ammo
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = true;
      if (this.items[i].kind === 'barrel') {
        this.items[i].hp = 28;
      }
    }
    this.bannerText = wave.banner;
    this.bannerTimer = 2.6;
    this.syncRenderResolution();
  }

  public resumeGame() {
    if (this.phase !== 'paused') return;
    audio.unlock();
    this.clearInputs();
    this.setPhase('playing');
    audio.startMusic();
    this.requestCanvasLock();
  }

  public pauseGame() {
    if (this.phase !== 'playing') return;
    this.clearInputs();
    this.exitPointerLock();
    audio.stopMusic();
    this.setPhase('paused');
  }

  public returnToTitle() {
    this.cancelPendingLoad();
    this.clearInputs();
    this.exitPointerLock();
    audio.stopMusic();
    this.dlcMode = false;
    this.dlcRound = 0;
    this.superArmor = false;
    this.maxArmor = 100;
    this.boosterChoices = [];
    this.activeBoosters = [];
    this.loadSector(0, true);
    this.setPhase('title');
  }

  public selectWeapon(w: WeaponId) {
    if (this.jojoMode && w !== 1) return;
    if (this.unlockedWeapons[w] && this.weapon !== w) {
      this.weapon = w;
      this.weaponRecoilY = 8;
      this.emitHud();
    }
  }

  public closeCheatList() {
    if (!this.showCheatList) return;
    this.showCheatList = false;
    this.clearInputs();
    this.emitHud(true);
  }

  public toggleMute() {
    audio.setMuted(!audio.isMuted());
    if (!audio.isMuted() && this.phase === 'playing') {
      audio.startMusic();
    }
    this.emitHud();
  }

  public toggleMusic() {
    audio.setMusicEnabled(!audio.isMusicEnabled(), this.phase === 'playing');
    this.emitHud();
  }

  public toggleAutomap() {
    this.showAutomap = !this.showAutomap;
    this.emitHud();
  }

  public toggleDebugMode() {
    if (!this.debugUnlocked) return;
    this.activateDebugMode();
  }

  private activateDebugMode(forceOn?: boolean) {
    this.debugUnlocked = true;
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem('inferno160_debug_unlocked', '1');
      }
    } catch {
      // Ignore storage access errors
    }
    this.debugMode = forceOn !== undefined ? forceOn : !this.debugMode;
    if (this.debugMode) {
      this.moveState.dashCooldown = -1.1;
      this.bannerText = 'MODO DEBUG ACTIVADO · DASH 200% + MINI HACHA PLASMA';
    } else {
      this.moveState.dashCooldown = Math.max(0, this.moveState.dashCooldown);
      this.bannerText = 'MODO DEBUG DESACTIVADO';
    }
    this.bannerTimer = 2.8;
    audio.playDebugUnlock();
    this.emitHud();
  }

  private applySecretCheat(action: SecretCheatAction) {
    audio.unlock();
    switch (action.type) {
      case 'debug':
        this.usedRunCheats = true;
        this.activateDebugMode();
        break;
      case 'level': {
        if (this.dlcMode) {
          this.bannerText = 'CHEATS DE NIVEL DESACTIVADOS EN CLICHE SURVIVOR';
          this.bannerTimer = 2.6;
          this.emitHud(true);
          return;
        }
        audio.playDebugUnlock();
        this.beginSectorLoad(action.sectorIndex, {
          isNewGame: true,
          fromGesture: false,
          preserveCheats: true,
          startMusicAfter: true,
          bannerOverride: `SALTO SECRETO · SECTOR ${action.sectorIndex + 1}`,
        });
        break;
      }
      case 'god':
        this.usedRunCheats = true;
        this.godMode = !this.godMode;
        if (this.godMode) {
          this.hp = this.maxHp;
          this.armor = this.maxArmor;
        }
        this.bannerText = this.godMode ? 'MODO DIOS ACTIVADO · INVULNERABLE' : 'MODO DIOS DESACTIVADO';
        this.bannerTimer = 2.6;
        audio.playDebugUnlock();
        this.emitHud();
        break;
      case 'arsenal': {
        this.usedRunCheats = true;
        if (this.jojoMode) {
          this.unlockedWeapons = [false, true, false, false, false, false];
          this.weapon = 1;
          this.jojoShotsLeft = JOJO_CLIP_SIZE;
          this.jojoReloadTimer = 0;
          this.ammo = { bullets: 999, shells: 999, cells: 999 };
        } else {
          const keepSword = this.unlockedWeapons[5];
          this.unlockedWeapons = [true, true, true, true, true, keepSword];
          this.ammo = this.dlcMode
            ? addUncappedAmmo(this.ammo, { bullets: 250, shells: 80, cells: 160 })
            : { bullets: 250, shells: 80, cells: 160 };
        }
        this.hp = this.maxHp;
        this.armor = this.maxArmor;
        this.pickupFlash = 0.6;
        this.bannerText = this.jojoMode
          ? 'JOJO · SALUD Y ARMADURA MÁXIMAS'
          : 'ARSENAL COMPLETO · MUNICIÓN Y SALUD MÁXIMAS';
        this.bannerTimer = 2.6;
        audio.playPickup();
        this.emitHud();
        break;
      }
      case 'fly':
        this.usedRunCheats = true;
        this.flyMode = !this.flyMode;
        if (this.flyMode) {
          this.moveState.vz = 0;
          this.moveState.grounded = false;
        }
        this.bannerText = this.flyMode
          ? 'MODO CREATIVO ACTIVADO · ESPACIO SUBIR / C BAJAR'
          : 'MODO CREATIVO DESACTIVADO';
        this.bannerTimer = 2.8;
        audio.playDebugUnlock();
        this.emitHud();
        break;
      case 'killall': {
        this.usedRunCheats = true;
        let eliminated = 0;
        for (const e of this.enemies) {
          if (e.active && !e.corpse && e.hp > 0) {
            e.shieldHp = 0;
            e.shieldMaxHp = 0;
            e.shieldTimer = 0;
            this.damageEnemy(e, e.hp + 9999, 0, 0);
            eliminated++;
          }
        }
        this.bannerText = `ANIQUILACIÓN TOTAL · ${eliminated} ENEMIGOS ELIMINADOS`;
        this.bannerTimer = 2.6;
        audio.playExplosion();
        this.emitHud();
        break;
      }
      case 'lusty': {
        if (this.dlcMode) {
          this.bannerText = 'CÓDIGO LUSTY DESACTIVADO EN CLICHE SURVIVOR';
          this.bannerTimer = 2.6;
          this.emitHud(true);
          return;
        }
        this.lustyMode = !this.lustyMode;
        if (this.lustyMode) {
          this.v2Mode = false;
        }
        if (this.sector.exitRequiresBoss && this.bossEnemy && !this.bossEnemy.corpse && this.bossEnemy.hp > 0) {
          const old = this.bossEnemy;
          const hpRatio = Math.max(0.1, old.hp / Math.max(1, old.maxHp));
          const nextKind: EnemyKind = this.lustyMode ? 'succubus' : 'cyberdemon';
          const replacement = this.createEnemy(old.id, nextKind, old.x, old.y);
          replacement.hp = Math.round(replacement.maxHp * hpRatio);
          replacement.state = 'chase';
          replacement.attackCooldown = 1.1;
          const idx = this.enemies.indexOf(old);
          if (idx >= 0) this.enemies[idx] = replacement;
          this.bossEnemy = replacement;
          this.syncRenderResolution();
        }
        this.bannerText = this.lustyMode
          ? 'EASTER EGG · SÚCUBO REINA ACTIVADA (256×256)'
          : 'SÚCUBO DESACTIVADA · CYBERDEMON RESTAURADO';
        this.bannerTimer = 3.0;
        audio.playDebugUnlock();
        this.emitHud(true);
        break;
      }
      case 'v2': {
        if (this.dlcMode) {
          this.bannerText = 'CÓDIGO V2 SOLO EN MODO CLÁSICO (O RONDA 25)';
          this.bannerTimer = 2.8;
          this.emitHud(true);
          return;
        }
        this.v2Mode = !this.v2Mode;
        if (this.v2Mode) {
          this.lustyMode = false;
        }
        if (this.sector.exitRequiresBoss && this.bossEnemy && !this.bossEnemy.corpse && this.bossEnemy.hp > 0) {
          const old = this.bossEnemy;
          const hpRatio = Math.max(0.1, old.hp / Math.max(1, old.maxHp));
          const nextKind: EnemyKind = this.v2Mode ? 'v2' : 'cyberdemon';
          const replacement = this.createEnemy(old.id, nextKind, old.x, old.y);
          replacement.hp = Math.round(replacement.maxHp * hpRatio);
          replacement.state = 'chase';
          replacement.attackCooldown = 1.0;
          const idx = this.enemies.indexOf(old);
          if (idx >= 0) this.enemies[idx] = replacement;
          this.bossEnemy = replacement;
          this.refreshActiveBoss();
          this.syncRenderResolution();
          if (this.v2Mode) audio.playTelegraph('v2');
        }
        this.bannerText = this.v2Mode
          ? this.sector.exitRequiresBoss
            ? 'EASTER EGG · V2 REEMPLAZA AL JEFE DEL SECTOR 5'
            : 'CÓDIGO V2 ACTIVADO · REEMPLAZARÁ AL JEFE DEL NIVEL 5'
          : 'V2 DESACTIVADO · CYBERDEMON RESTAURADO';
        this.bannerTimer = 3.0;
        audio.playDebugUnlock();
        this.emitHud(true);
        break;
      }
      case 'secretSword':
        if (this.jojoMode) {
          this.bannerText = 'MODO JOJO BLOQUEA OTRAS ARMAS';
          this.bannerTimer = 2.6;
          this.emitHud(true);
          return;
        }
        this.usedRunCheats = true;
        this.unlockedWeapons[5] = true;
        this.weapon = 5;
        this.weaponRecoilY = 8;
        this.pickupFlash = 0.6;
        this.bannerText = 'ARMA SECRETA · ESPADA DE PLASMA ROJA';
        this.bannerTimer = 2.8;
        audio.playDebugUnlock();
        this.emitHud(true);
        break;
      case 'jojo':
        if (this.phase !== 'title') {
          this.bannerText = 'ESCRIBE "jojo" EN LA PANTALLA DE INICIO';
          this.bannerTimer = 2.6;
          this.emitHud(true);
          return;
        }
        this.jojoMode = !this.jojoMode;
        this.jojoShotsLeft = JOJO_CLIP_SIZE;
        this.jojoReloadTimer = 0;
        this.jojoLastHand = 1;
        if (this.jojoMode) {
          this.unlockedWeapons = [false, true, false, false, false, false];
          this.weapon = 1;
        } else {
          this.unlockedWeapons = [true, true, true, false, false, false];
          this.weapon = 2;
        }
        this.bannerText = this.jojoMode
          ? 'EASTER EGG · PERSONAJE JOJO ACTIVADO'
          : 'MODO JOJO DESACTIVADO';
        this.bannerTimer = 2.8;
        audio.playDebugUnlock();
        this.emitHud(true);
        break;
      case 'cliche':
        this.showCheatList = false;
        this.startClicheDlc(false, true);
        break;
      case 'list':
        this.showCheatList = !this.showCheatList;
        if (this.showCheatList) {
          this.clearInputs();
          this.exitPointerLock();
        }
        audio.playDebugUnlock();
        this.emitHud(true);
        break;
    }
  }

  public setAutomapCanvas(canvas: HTMLCanvasElement | null) {
    this.automapCanvas = canvas;
    this.automapCtx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
    if (this.automapCtx) {
      this.automapCtx.imageSmoothingEnabled = false;
    }
    this.lastMapX = -999;
  }

  private setPhase(next: GamePhase) {
    this.phase = next;
    if (typeof document !== 'undefined') {
      document.body.dataset.state = next === 'victory' ? 'gameover' : next;
    }
    this.emitHud(true);
  }

  private requestCanvasLock() {
    try {
      if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback to keyboard/drag look seamlessly
    }
  }

  private exitPointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  private refreshActiveBoss() {
    let best: Enemy | null = null;
    let bestScore = -1;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const isBoss =
        e.kind === 'cyberdemon' || e.kind === 'succubus' || e.kind === 'helllord' || e.kind === 'v2';
      if (!isBoss) continue;
      const alive = e.active && !e.corpse && e.hp > 0 ? 10 : 0;
      const kindPrio =
        e.kind === 'v2' ? 4 : e.kind === 'helllord' ? 3 : e.kind === 'succubus' ? 2 : 1;
      const score = alive + kindPrio;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    this.bossEnemy = best;
  }

  private syncRenderResolution() {
    let hasCampaignSuccubus = false;
    let hasDlcHiResBoss = false;
    if (this.phase === 'playing' || this.phase === 'loading') {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.active || e.corpse || e.hp <= 0) continue;
        if (e.kind === 'v2') {
          hasDlcHiResBoss = true;
        } else if (e.kind === 'succubus' || e.kind === 'helllord') {
          if (this.dlcMode) hasDlcHiResBoss = true;
          else hasCampaignSuccubus = true;
        }
      }
    }
    // Campaign Lusty Easter Egg preserves 256x256; Cliche Survivor bosses & V2 use crisp 160x160 for ultra-smooth 60 FPS
    const targetRes = hasCampaignSuccubus ? 256 : hasDlcHiResBoss ? 160 : RENDER_W;
    if (targetRes !== this.currentRenderRes) {
      this.currentRenderRes = targetRes;
      this.canvas.width = targetRes;
      this.canvas.height = targetRes;
      this.raycaster.setResolution(this.ctx, targetRes, targetRes);
    }
  }

  private clearInputs() {
    this.heldKeys.clear();
    this.justPressedKeys.clear();
    this.mouseDown = false;
    this.mouseJustPressed = false;
    this.pendingMouseDeltaX = 0;
  }

  private loadSector(idx: number, isTitlePreview: boolean, sectorOverride?: SectorDef) {
    this.sectorIdx = Math.max(0, Math.min(SECTORS.length - 1, idx));
    this.sector =
      sectorOverride ??
      (this.dlcMode && !isTitlePreview
        ? isClicheHellRound(this.dlcRound)
          ? HELL_ARENA_SECTOR
          : SECTORS[4]
        : SECTORS[this.sectorIdx]);
    this.automapCacheDirty = true;

    const startElev = getGroundElevation(
      this.sector.elevations,
      this.sector.width,
      this.sector.height,
      this.sector.playerStart.x,
      this.sector.playerStart.y
    );

    this.moveState = {
      x: this.sector.playerStart.x,
      y: this.sector.playerStart.y,
      z: startElev,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      coyoteTimer: 0.12,
      jumpBufferTimer: 0,
      dashTimer: 0,
      dashCooldown: this.debugMode ? -1.1 : 0,
      dashDirX: 1,
      dashDirY: 0,
      airJumpsLeft: 0,
    };
    this.pAngle = this.sector.playerStart.angle;
    this.exitUnlocked = !this.sector.exitRequiresBoss;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.landingDip = 0;
    this.muzzleFlash = 0;
    this.hurtFlash = 0;
    this.pickupFlash = 0;
    this.deathBeatTimer = 0;
    this.dashSlashGraceTimer = 0;
    this.slashWindowTimer = 0;
    this.slashHitDone = false;
    this.slashDashEmpowered = false;

    this.aimDeviationNorm = 0;
    this.aimLocked = false;
    this.lockedTargetAngle = null;
    this.lockedTargetZ = null;

    this.enemies = this.sector.enemies.map((e, i) => {
      const resolvedKind: EnemyKind =
        !this.dlcMode && e.kind === 'cyberdemon'
          ? this.v2Mode
            ? 'v2'
            : this.lustyMode
            ? 'succubus'
            : e.kind
          : e.kind;
      return this.createEnemy(i + 1, resolvedKind, e.x, e.y);
    });
    this.refreshActiveBoss();
    this.syncRenderResolution();
    this.hiveCursor = 0;
    this.automapSyncTimer = 0.25;
    this.lastMapX = -999;
    this.activeEnemyProjectiles = 0;

    this.items = this.sector.items.map((it, i) => ({
      id: i + 1,
      active: true,
      kind: it.kind,
      x: it.x,
      y: it.y,
      z: getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, it.x, it.y),
      hp: it.kind === 'barrel' ? 28 : 0,
      hitFlash: 0,
      bobOffset: i * 1.3,
    }));

    this.banners = (this.sector.banners ?? []).map((b) => ({
      x: b.x,
      y: b.y,
      z: getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, b.x, b.y),
    }));

    for (const p of this.projectiles) p.active = false;
    for (const pt of this.particles) pt.active = false;

    if (!isTitlePreview) {
      this.bannerText = this.sector.name;
      this.bannerTimer = 2.6;
    } else {
      this.bannerText = '';
      this.bannerTimer = 0;
    }
  }

  private createEnemy(id: number, kind: EnemyKind, x: number, y: number): Enemy {
    const stats: Record<EnemyKind, { hp: number; speed: number; radius: number }> = {
      trooper: { hp: 50, speed: 3.1, radius: 0.32 },
      imp: { hp: 75, speed: 3.6, radius: 0.34 },
      pinky: { hp: 110, speed: 5.2, radius: 0.38 },
      baron: { hp: 230, speed: 2.7, radius: 0.44 },
      cyberdemon: { hp: getBossMaxHp('cyberdemon', this.dlcMode, this.dlcRound), speed: 4.15, radius: 0.68 },
      succubus: { hp: getBossMaxHp('succubus', this.dlcMode, this.dlcRound), speed: 4.75, radius: 0.62 },
      helllord: { hp: getBossMaxHp('helllord', this.dlcMode, this.dlcRound), speed: 4.85, radius: 0.72 },
      v2: { hp: getBossMaxHp('v2', this.dlcMode, this.dlcRound), speed: 7.4, radius: 0.64 },
    };
    const s = stats[kind];
    const spawnZ = getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, x, y);
    const safePos = ensureFreePosition(
      x,
      y,
      s.radius,
      this.sector.grid,
      this.sector.width,
      this.sector.height,
      this.sector.elevations,
      spawnZ,
      0.42
    );
    const finalZ = getGroundElevation(
      this.sector.elevations,
      this.sector.width,
      this.sector.height,
      safePos.x,
      safePos.y
    );
    return {
      id,
      active: true,
      kind,
      x: safePos.x,
      y: safePos.y,
      z: finalZ,
      vx: 0,
      vy: 0,
      hp: s.hp,
      maxHp: s.hp,
      speed: s.speed,
      radius: s.radius,
      state: 'chase',
      stateTimer: 0.5 + Math.random() * 0.6,
      hitFlashTimer: 0,
      animPhase: Math.random() * 4,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      attackCooldown: 1.5 + Math.random() * 1.2,
      hasAttackToken: false,
      koTimer: 0,
      corpse: false,
      steerX: 0,
      steerY: 0,
      cachedSight: false,
      shieldHp: 0,
      shieldMaxHp: 0,
      shieldTimer: 0,
      shieldCooldown: kind === 'succubus' ? 4.0 : 0,
      shieldPhaseCount: 0,
      attackPattern: 0,
      dashTimer: 0,
      teleportCooldown: kind === 'v2' ? 1.15 : 0,
    };
  }

  private step(dt: number) {
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.landingDip = this.landingDip * Math.exp(-14 * dt);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 11);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3.2);
    this.pickupFlash = Math.max(0, this.pickupFlash - dt * 4.5);
    this.weaponFireAnim = Math.max(0, this.weaponFireAnim - dt);
    this.weaponRecoilY = Math.max(0, this.weaponRecoilY - dt * 52);

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = '';
    }
    if (this.faceMoodTimer > 0) {
      this.faceMoodTimer = Math.max(0, this.faceMoodTimer - dt);
      if (this.faceMoodTimer === 0 && this.hp > 0) {
        this.faceMood = 'normal';
      }
    }

    this.updateParticles(dt);

    if (this.phase === 'title') {
      this.titleTourTime += dt;
      // Serene snowy Alpine canyon pass glide looking East toward courtyard & red banners
      this.moveState.x = 7.5 + Math.sin(this.titleTourTime * 0.34) * 3.0;
      this.moveState.y = 31.0 + Math.cos(this.titleTourTime * 0.25) * 0.55;
      this.moveState.z = 0.35 + Math.sin(this.titleTourTime * 0.45) * 0.08;
      this.pAngle = Math.sin(this.titleTourTime * 0.28) * 0.24;
      const maxTourDistSq = MAX_RENDER_DIST * MAX_RENDER_DIST;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        const dx = e.x - this.moveState.x;
        const dy = e.y - this.moveState.y;
        if (dx * dx + dy * dy <= maxTourDistSq) {
          e.animPhase += dt * 3.5;
        }
      }
      this.justPressedKeys.clear();
      this.mouseJustPressed = false;
      this.pendingMouseDeltaX = 0;
      return;
    }

    if (this.phase !== 'playing' || this.showCheatList) {
      this.justPressedKeys.clear();
      this.mouseJustPressed = false;
      this.pendingMouseDeltaX = 0;
      return;
    }

    if (this.deathBeatTimer > 0) {
      this.deathBeatTimer -= dt;
      if (this.deathBeatTimer <= 0) {
        this.exitPointerLock();
        audio.stopMusic();
        this.setPhase('gameover');
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.jojoMode && this.jojoReloadTimer > 0) {
      this.jojoReloadTimer = Math.max(0, this.jojoReloadTimer - dt);
      if (this.jojoReloadTimer === 0) {
        this.jojoShotsLeft = JOJO_CLIP_SIZE;
        audio.playJojoReloadReady();
        this.emitHud(false);
      }
    }

    // 1. Look / Turn
    const turnSpeed = 3.05;
    if (this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyQ')) {
      this.pAngle -= turnSpeed * dt;
    }
    if (this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyE')) {
      this.pAngle += turnSpeed * dt;
    }
    if (this.pendingMouseDeltaX !== 0) {
      this.pAngle += this.pendingMouseDeltaX * 0.0028;
      this.pendingMouseDeltaX = 0;
    }
    this.pAngle = normalizeAngle(this.pAngle);

    // 2. Movement, Single Jump (Space) & Dash (Shift) — or Creative Fly Mode (secret code)
    let forward = 0;
    let strafe = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) forward += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) forward -= 1;
    if (this.heldKeys.has('KeyD')) strafe += 1;
    if (this.heldKeys.has('KeyA')) strafe -= 1;

    const cos = Math.cos(this.pAngle);
    const sin = Math.sin(this.pAngle);
    const wishX = cos * forward - sin * strafe;
    const wishY = sin * forward + cos * strafe;

    const prevX = this.moveState.x;
    const prevY = this.moveState.y;

    const jumpPressed = this.justPressedKeys.has('Space');
    const jumpHeld = this.heldKeys.has('Space');
    const dashPressed =
      this.justPressedKeys.has('ShiftLeft') || this.justPressedKeys.has('ShiftRight');

    this.dashSlashGraceTimer = Math.max(0, this.dashSlashGraceTimer - dt);
    this.dashIframeTimer = Math.max(0, this.dashIframeTimer - dt);
    this.dashIframeGuardTimer = Math.max(0, this.dashIframeGuardTimer - dt);
    this.dashIframeFeedbackGuard = Math.max(0, this.dashIframeFeedbackGuard - dt);

    if (this.flyMode) {
      const wishLen = Math.hypot(wishX, wishY);
      const flySpeed = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') ? 16.0 : 10.5;
      const vx = wishLen > 0.05 ? (wishX / wishLen) * flySpeed : 0;
      const vy = wishLen > 0.05 ? (wishY / wishLen) * flySpeed : 0;
      let vz = 0;
      if (jumpHeld) vz += 6.2;
      if (this.heldKeys.has('KeyC')) vz -= 6.2;
      this.moveState.x = Math.max(0.5, Math.min(this.sector.width - 0.5, this.moveState.x + vx * dt));
      this.moveState.y = Math.max(0.5, Math.min(this.sector.height - 0.5, this.moveState.y + vy * dt));
      const minZ = getGroundElevation(
        this.sector.elevations,
        this.sector.width,
        this.sector.height,
        this.moveState.x,
        this.moveState.y
      );
      this.moveState.z = Math.max(minZ, Math.min(12.0, this.moveState.z + vz * dt));
      this.moveState.vx = vx;
      this.moveState.vy = vy;
      this.moveState.vz = vz;
      this.moveState.grounded = this.moveState.z <= minZ + 0.02;
      this.moveState.dashCooldown = -1.1;
      if (dashPressed) {
        audio.playDash();
        this.dashSlashGraceTimer = 0.44;
        if (this.dlcMods.dashIframes && this.dashIframeGuardTimer <= 0) {
          this.dashIframeTimer = DASH_IFRAME_DURATION;
          this.dashIframeGuardTimer = DASH_IFRAME_GUARD_COOLDOWN;
        }
      }
    } else {
      const moveRes = stepUltrakillPhysics(
        this.moveState,
        { wishX, wishY, jumpPressed, jumpHeld, dashPressed, lookAngle: this.pAngle },
        this.sector.grid,
        this.sector.elevations,
        this.sector.width,
        this.sector.height,
        dt,
        this.debugMode ? 2 : this.dlcMods.dashMaxPct,
        this.sector.ceilings,
        {
          speedMult: this.dlcMods.dashSpeedMult,
          durationMult: this.dlcMods.dashDurationMult,
          cooldownMult: this.dlcMods.dashCooldownMult,
        }
      );

      if (moveRes.didJump) {
        audio.playJump();
      }
      if (moveRes.didDash) {
        audio.playDash();
        this.dashSlashGraceTimer = 0.44;
        if (this.dlcMods.dashIframes && this.dashIframeGuardTimer <= 0) {
          this.dashIframeTimer = DASH_IFRAME_DURATION;
          this.dashIframeGuardTimer = DASH_IFRAME_GUARD_COOLDOWN;
        }
        if (this.slashWindowTimer > 0) {
          this.slashDashEmpowered = true;
        }
        this.trauma = Math.min(1, this.trauma + 0.14);
      }
      if (moveRes.landedSpeed > 2.2) {
        this.landingDip = Math.min(12, moveRes.landedSpeed * 1.4);
      }

      if (this.moveState.grounded) {
        this.walkDist += Math.hypot(this.moveState.x - prevX, this.moveState.y - prevY);
      }
    }

    // 3. Weapon Switching (1 = Hacha, 2 = Pistola, 3 = Escopeta, 4 = Chaingun, 5 = Plasma, 6 = Espada Roja Secreta)
    if (this.justPressedKeys.has('Digit1')) this.selectWeapon(0);
    if (this.justPressedKeys.has('Digit2')) this.selectWeapon(1);
    if (this.justPressedKeys.has('Digit3')) this.selectWeapon(2);
    if (this.justPressedKeys.has('Digit4')) this.selectWeapon(3);
    if (this.justPressedKeys.has('Digit5')) this.selectWeapon(4);
    if (this.justPressedKeys.has('Digit6')) this.selectWeapon(5);
    if (this.justPressedKeys.has('KeyV')) {
      this.selectWeapon(0);
    }

    // 4. Subtle Auto-Aim & Deviating Aim-Bar Update
    const autoAimRange = this.bossEnemy && !this.bossEnemy.corpse ? 24 : MAX_RENDER_DIST;
    const target = findAutoAimTarget(
      this.moveState.x,
      this.moveState.y,
      this.pAngle,
      this.enemies,
      this.sector.grid,
      this.sector.width,
      this.sector.height,
      HALF_FOV,
      autoAimRange
    );

    if (target) {
      this.aimLocked = true;
      this.lockedTargetAngle = target.targetAngle;
      let lockedZ: number | null = null;
      for (let i = 0; i < this.enemies.length; i++) {
        if (this.enemies[i].id === target.enemyId) {
          lockedZ = this.enemies[i].z + 0.45;
          break;
        }
      }
      this.lockedTargetZ = lockedZ;
      this.aimDeviationNorm = stepAimDeviation(this.aimDeviationNorm, target.screenNormX, dt);
    } else {
      this.aimLocked = false;
      this.lockedTargetAngle = null;
      this.lockedTargetZ = null;
      this.aimDeviationNorm = stepAimDeviation(this.aimDeviationNorm, null, dt);
    }

    // 5. Firing Weapons / Melee Slash (Click / F / Ctrl / Enter / V)
    this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);
    const curSpec = WEAPON_SPECS[this.weapon];
    const hasJustPressedFire =
      this.mouseJustPressed ||
      this.justPressedKeys.has('KeyF') ||
      this.justPressedKeys.has('KeyV') ||
      this.justPressedKeys.has('ControlLeft') ||
      this.justPressedKeys.has('ControlRight') ||
      this.justPressedKeys.has('Enter');
    const hasHeldFire =
      this.mouseDown ||
      this.heldKeys.has('KeyF') ||
      this.heldKeys.has('KeyV') ||
      this.heldKeys.has('ControlLeft') ||
      this.heldKeys.has('ControlRight') ||
      this.heldKeys.has('Enter');

    const zeroCdDebugAxe = this.debugMode && this.weapon === 0 && !this.jojoMode;
    const jojoReloadBlocked = this.jojoMode && this.weapon === 1 && this.jojoReloadTimer > 0;
    if (
      !jojoReloadBlocked &&
      resolveWeaponFireInput(curSpec.automatic, zeroCdDebugAxe, hasJustPressedFire, hasHeldFire, this.weaponCooldown)
    ) {
      this.fireCurrentWeapon(target?.angleDiff ?? 0);
    }

    // Active slash hitbox during swing window (supports Slash->Dash, base axe blocking or parry booster, and Debug projectile parry!)
    if (this.slashWindowTimer > 0) {
      this.slashWindowTimer = Math.max(0, this.slashWindowTimer - dt);
      if (!this.jojoMode && (this.weapon === 0 || this.weapon === 5)) {
        if (this.debugMode || this.dlcMods.baseAxeParry || this.dlcMods.plasmaAxe) {
          this.deflectProjectiles(this.dlcMods.baseAxeParry && this.dlcMods.plasmaAxe ? 4.35 : 3.8);
        } else {
          this.blockProjectiles();
        }
        if (!this.slashHitDone) {
          const isDashingNow =
            this.moveState.dashTimer > 0 || this.dashSlashGraceTimer > 0 || this.slashDashEmpowered;
          const activeMelee = WEAPON_SPECS[this.weapon];
          const hasPlasmaAxe = this.weapon === 0 && (this.debugMode || this.dlcMods.plasmaAxe);
          const baseMeleeDamage = hasPlasmaAxe && !this.debugMode ? 85 : activeMelee.damage;
          const dmgMult =
            this.weapon === 5
              ? Math.max(this.dlcMods.weaponDamageMult[0] ?? 1, this.dlcMods.weaponDamageMult[5] ?? 1)
              : this.dlcMods.weaponDamageMult[this.weapon] ?? 1;
          const strikeMult = 1.0;
          const plasmaReachBonus =
            hasPlasmaAxe && !this.debugMode ? (this.dlcMods.baseAxeParry ? 0.55 : 0.35) : 0;
          const hitDuringSwing = this.performMeleeStrike(
            Math.round(baseMeleeDamage * dmgMult * strikeMult),
            activeMelee.knockback,
            (activeMelee.meleeRange ?? 2.75) + plasmaReachBonus + (isDashingNow ? 0.55 : 0),
            isDashingNow
          );
          if (hitDuringSwing) {
            this.slashHitDone = true;
            const hitPause =
              this.weapon === 5
                ? isDashingNow
                  ? 0.06
                  : 0.045
                : isDashingNow
                ? 0.075
                : activeMelee.hitstop;
            this.hitstopTimer = Math.max(this.hitstopTimer, hitPause);
            audio.playHit(true);
          }
        }
      }
    }

    // 6. Update Items, Enemies & Projectiles
    this.updateItems(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);

    // 7. Summit Exit Switch Trigger OR Cliche Survivor DLC Wave Progression
    if (this.dlcMode) {
      let aliveCount = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.active && !e.corpse && e.hp > 0) aliveCount++;
      }
      if (aliveCount === 0) {
        if (isClicheFinalRound(this.dlcRound)) {
          this.clearInputs();
          this.exitPointerLock();
          audio.stopMusic();
          audio.playExitOpen();
          this.bannerText = '¡V2 DERROTADO · ARENA CLICHE SURVIVOR COMPLETADA!';
          this.bannerTimer = 4.0;
          this.setPhase('victory');
          return;
        }
        let roundRewardBanner = '';
        if (shouldUnlockPlasmaAxeOnRoundClear(this.dlcRound, this.dlcMode)) {
          this.dlcMods = {
            ...this.dlcMods,
            plasmaAxe: true,
            baseAxeParry: true,
          };
          roundRewardBanner = '¡RONDA 10 SUPERADA · HACHA DE PLASMA DESBLOQUEADA!';
        }
        if (isClicheBoosterRound(this.dlcRound)) {
          this.clearInputs();
          this.exitPointerLock();
          this.boosterChoices = generateBoosterChoices(this.dlcMods, this.unlockedWeapons, this.dlcRound);
          if (roundRewardBanner) {
            this.bannerText = roundRewardBanner;
            this.bannerTimer = 3.6;
          }
          audio.playDebugUnlock();
          this.setPhase('booster');
          return;
        }
        this.dlcRound += 1;
        this.spawnDlcWave(this.dlcRound);
        if (roundRewardBanner) {
          this.bannerText = roundRewardBanner;
          this.bannerTimer = 3.6;
        }
        audio.playExitOpen();
      }
    } else {
      const exDist = Math.hypot(
        this.moveState.x - this.sector.exitPos.x,
        this.moveState.y - this.sector.exitPos.y
      );
      const bossAlive = Boolean(
        this.sector.exitRequiresBoss && this.bossEnemy && !this.bossEnemy.corpse && this.bossEnemy.hp > 0
      );
      if (!bossAlive && this.exitUnlocked && exDist < 1.35) {
        this.advanceSector();
      } else if (bossAlive && exDist < 2.2 && this.bannerTimer <= 0.15) {
        const bossLabel =
          this.bossEnemy?.kind === 'v2'
            ? 'V2'
            : this.bossEnemy?.kind === 'succubus'
            ? 'LA SÚCUBO REINA'
            : 'EL CYBERDEMON';
        this.bannerText = `SALIDA SELLADA · DERROTA A ${bossLabel}`;
        this.bannerTimer = 2.0;
      }
    }

    this.justPressedKeys.clear();
    this.mouseJustPressed = false;
  }

  private fireCurrentWeapon(lockedAngleDiff: number, cooldownOverride?: number) {
    if (this.jojoMode) {
      if (this.weapon !== 1) {
        this.weapon = 1;
      }
      if (this.jojoReloadTimer > 0) {
        return;
      }
      if (this.jojoShotsLeft <= 0) {
        this.jojoReloadTimer = JOJO_RELOAD_SECONDS;
        this.emitHud(true);
        return;
      }

      this.jojoLastHand = this.jojoLastHand === 0 ? 1 : 0;
      this.jojoShotsLeft = Math.max(0, this.jojoShotsLeft - 1);
      if (this.jojoShotsLeft === 0) {
        this.jojoReloadTimer = JOJO_RELOAD_SECONDS;
      }

      this.weaponCooldown = cooldownOverride ?? JOJO_SHOT_COOLDOWN;
      this.weaponFireAnim = 0.14;
      this.weaponRecoilY = 4;
      this.muzzleFlash = 0.52;
      this.trauma = Math.min(1, this.trauma + 0.18);
      if (this.faceMood !== 'pain') {
        this.faceMood = 'rage';
        this.faceMoodTimer = 0.25;
      }
      audio.playJojoShot();

      if (this.lockedTargetAngle !== null && Math.abs(lockedAngleDiff) > 0.03) {
        this.pAngle = normalizeAngle(this.pAngle + lockedAngleDiff * 0.08);
      }

      const fireAngle = this.lockedTargetAngle ?? this.pAngle;
      const startZ = this.moveState.z + 0.44;
      const targetZ = this.lockedTargetZ ?? startZ;
      const dist = this.lockedTargetAngle !== null ? 9 : 12;
      const aimX = this.moveState.x + Math.cos(fireAngle) * dist;
      const aimY = this.moveState.y + Math.sin(fireAngle) * dist;
      const sideSign = this.jojoLastHand === 0 ? -1 : 1;
      const perpX = -Math.sin(this.pAngle) * 0.16 * sideSign;
      const perpY = Math.cos(this.pAngle) * 0.16 * sideSign;
      const spawnX = this.moveState.x + Math.cos(this.pAngle) * 0.42 + perpX;
      const spawnY = this.moveState.y + Math.sin(this.pAngle) * 0.42 + perpY;
      const toTargetX = aimX - spawnX;
      const toTargetY = aimY - spawnY;
      const toTargetLen = Math.max(0.1, Math.hypot(toTargetX, toTargetY));
      const vx = (toTargetX / toTargetLen) * JOJO_PROJECTILE_SPEED;
      const vy = (toTargetY / toTargetLen) * JOJO_PROJECTILE_SPEED;
      const vz = ((targetZ - startZ) / Math.max(1, dist)) * JOJO_PROJECTILE_SPEED;
      const nailDmg = computeJojoNailDamage(this.dlcMods.weaponDamageMult[0] ?? 1);
      this.spawnProjectile(true, 'nail_ray', spawnX, spawnY, startZ, vx, vy, vz, nailDmg);
      this.emitHud(false);
      return;
    }

    let spec = WEAPON_SPECS[this.weapon];
    if (spec.ammoType !== 'melee' && this.ammo[spec.ammoType] < spec.ammoCost) {
      if (this.ammo.shells > 0) {
        this.weapon = 2;
        spec = WEAPON_SPECS[2];
      } else if (this.ammo.bullets > 0) {
        this.weapon = 1;
        spec = WEAPON_SPECS[1];
      } else {
        this.weapon = 0;
        spec = WEAPON_SPECS[0];
      }
    }

    if (spec.ammoType !== 'melee') {
      this.ammo[spec.ammoType] = Math.max(0, this.ammo[spec.ammoType] - spec.ammoCost);
    }
    const zeroCdDebugAxe = this.debugMode && spec.id === 0;
    const hasPlasmaAxe = spec.id === 0 && (this.debugMode || this.dlcMods.plasmaAxe);
    const baseDamage = hasPlasmaAxe && !this.debugMode ? 85 : spec.damage;
    const dmgMult =
      spec.id === 5
        ? Math.max(this.dlcMods.weaponDamageMult[0] ?? 1, this.dlcMods.weaponDamageMult[5] ?? 1)
        : this.dlcMods.weaponDamageMult[spec.id] ?? 1;
    const scaledDamage = Math.round(baseDamage * dmgMult);
    this.weaponCooldown = zeroCdDebugAxe
      ? 0
      : cooldownOverride ?? (hasPlasmaAxe ? (this.dlcMods.baseAxeParry ? 0.22 : 0.26) : spec.cooldown);
    this.weaponFireAnim = spec.isMelee
      ? spec.id === 5
        ? 0.20
        : zeroCdDebugAxe
        ? 0.14
        : hasPlasmaAxe
        ? 0.16
        : 0.22
      : 0.09;
    this.weaponRecoilY = spec.id === 2 ? 11 : spec.isMelee ? 0 : 6;
    this.muzzleFlash = spec.isMelee ? (spec.id === 5 ? 0.30 : 0.22) : spec.id === 2 ? 1.0 : 0.72;
    this.trauma = Math.min(1, this.trauma + spec.shake);

    if (this.faceMood !== 'pain') {
      this.faceMood = 'rage';
      this.faceMoodTimer = 0.25;
    }

    const isDashSlash =
      Boolean(spec.isMelee) && (this.moveState.dashTimer > 0 || this.dashSlashGraceTimer > 0);
    audio.playShot(spec.id, isDashSlash || hasPlasmaAxe);

    if (this.lockedTargetAngle !== null && Math.abs(lockedAngleDiff) > 0.03) {
      this.pAngle = normalizeAngle(this.pAngle + lockedAngleDiff * (spec.isMelee ? 0.25 : 0.08));
    }

    if (spec.isMelee) {
      this.slashWindowTimer = spec.id === 5 ? 0.16 : zeroCdDebugAxe ? 0.14 : 0.16;
      this.slashHitDone = false;
      this.slashDashEmpowered = isDashSlash;
      if (this.debugMode || this.dlcMods.baseAxeParry || this.dlcMods.plasmaAxe) {
        this.deflectProjectiles(this.dlcMods.baseAxeParry && this.dlcMods.plasmaAxe ? 4.35 : 3.8);
      } else {
        this.blockProjectiles();
      }
      const plasmaReachBonus = hasPlasmaAxe && !this.debugMode ? (this.dlcMods.baseAxeParry ? 0.55 : 0.35) : 0;
      const hitMelee = this.performMeleeStrike(
        scaledDamage,
        spec.knockback,
        (spec.meleeRange ?? 2.75) + plasmaReachBonus + (isDashSlash ? 0.55 : 0),
        isDashSlash
      );
      if (hitMelee) {
        this.slashHitDone = true;
        const hitPause =
          spec.id === 5
            ? isDashSlash
              ? 0.06
              : 0.045
            : isDashSlash
            ? 0.075
            : spec.hitstop;
        this.hitstopTimer = Math.max(this.hitstopTimer, hitPause);
        audio.playHit(true);
      }
      return;
    }

    const baseFireAngle = this.lockedTargetAngle ?? this.pAngle;

    if (spec.isProjectile) {
      const ang = baseFireAngle + (Math.random() - 0.5) * spec.spreadRad;
      const startZ = this.moveState.z + 0.44;
      const targetZ = this.lockedTargetZ ?? startZ;
      const dist = this.lockedTargetAngle !== null ? 8 : 10;
      const vz = ((targetZ - startZ) / Math.max(1, dist)) * spec.projectileSpeed;
      this.spawnProjectile(
        true,
        'plasma',
        this.moveState.x + Math.cos(ang) * 0.4,
        this.moveState.y + Math.sin(ang) * 0.4,
        startZ,
        Math.cos(ang) * spec.projectileSpeed,
        Math.sin(ang) * spec.projectileSpeed,
        vz,
        scaledDamage
      );
      return;
    }

    let anyHit = false;
    for (let p = 0; p < spec.pellets; p++) {
      const ang = baseFireAngle + (Math.random() - 0.5) * spec.spreadRad;
      if (this.castHitscanPellet(ang, scaledDamage, spec.knockback, spec.muzzleColor)) {
        anyHit = true;
      }
    }

    if (anyHit) {
      this.hitstopTimer = Math.max(this.hitstopTimer, spec.hitstop);
      audio.playHit(spec.id === 2);
    }
  }

  private performMeleeStrike(
    damage: number,
    knockback: number,
    range: number,
    isDashSlash = false
  ): boolean {
    const px = this.moveState.x;
    const py = this.moveState.y;
    let bestEnemy: Enemy | null = null;
    let bestDist = range;
    const cone = this.weapon === 5 ? 1.15 : isDashSlash ? 1.05 : 0.92;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active || e.corpse || e.hp <= 0) continue;
      const dx = e.x - px;
      const dy = e.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist > bestDist) continue;
      const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - this.pAngle));
      if (angleDiff <= cone && hasLineOfSight(this.sector.grid, this.sector.width, this.sector.height, px, py, e.x, e.y)) {
        bestDist = dist;
        bestEnemy = e;
      }
    }

    if (bestEnemy) {
      const nx = (bestEnemy.x - px) / Math.max(0.2, bestDist);
      const ny = (bestEnemy.y - py) / Math.max(0.2, bestDist);
      const isBoss =
        bestEnemy.kind === 'cyberdemon' ||
        bestEnemy.kind === 'succubus' ||
        bestEnemy.kind === 'helllord' ||
        bestEnemy.kind === 'v2';
      const slashRes = computeMeleeSlashDamage(damage, bestEnemy.hp, isDashSlash, isBoss);
      const finalKb = slashRes.isInstakill ? knockback * 1.8 : isBoss ? knockback * 0.35 : knockback;
      this.damageEnemy(bestEnemy, slashRes.damage, nx * finalKb, ny * finalKb);

      if (slashRes.isInstakill) {
        this.trauma = Math.min(1, this.trauma + 0.45);
        this.pickupFlash = Math.max(this.pickupFlash, 0.35);
        this.spawnBurst(bestEnemy.x, bestEnemy.y, bestEnemy.z + 0.55, 16, packRgba(255, 215, 75), 5.4);
        this.moveState.vx *= 0.65;
        this.moveState.vy *= 0.65;
      } else if (bestDist > 1.1) {
        // Ultrakill melee lunge pull toward mid-range target
        this.moveState.vx += nx * 2.6;
        this.moveState.vy += ny * 2.6;
      } else {
        this.moveState.vx *= 0.35;
        this.moveState.vy *= 0.35;
      }
      this.spawnBurst(bestEnemy.x, bestEnemy.y, bestEnemy.z + 0.5, 8, packRgba(255, 225, 110), 3.8);
      return true;
    }

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active || it.kind !== 'barrel') continue;
      const dx = it.x - px;
      const dy = it.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist <= range && Math.abs(normalizeAngle(Math.atan2(dy, dx) - this.pAngle)) <= 0.72) {
        it.hp -= damage;
        it.hitFlash = 0.08;
        this.spawnBurst(it.x, it.y, it.z + 0.4, 6, packRgba(120, 255, 90), 2.8);
        if (it.hp <= 0) this.detonateBarrel(it);
        return true;
      }
    }

    // Wall sparks when grinding against nearby rock/metal
    const wx = px + Math.cos(this.pAngle) * 1.1;
    const wy = py + Math.sin(this.pAngle) * 1.1;
    const gx = Math.floor(wx);
    const gy = Math.floor(wy);
    if (
      gx >= 0 &&
      gy >= 0 &&
      gx < this.sector.width &&
      gy < this.sector.height &&
      this.sector.grid[gy * this.sector.width + gx] > 0
    ) {
      this.spawnBurst(px + Math.cos(this.pAngle) * 0.75, py + Math.sin(this.pAngle) * 0.75, this.moveState.z + 0.44, 4, packRgba(255, 215, 95), 2.4);
    }
    return false;
  }

  private blockProjectiles(): boolean {
    const px = this.moveState.x;
    const py = this.moveState.y;
    const maxReach = this.weapon === 5 ? 2.55 : 2.05;
    let blocked = false;

    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active || p.fromPlayer) continue;
      if (canBlockProjectile(p.x, p.y, px, py, this.pAngle, maxReach, 1.45)) {
        p.active = false;
        blocked = true;
      }
    }

    if (blocked) {
      audio.playParry();
      this.pickupFlash = Math.max(this.pickupFlash, 0.16);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.02);
    }
    return blocked;
  }

  private deflectProjectiles(maxReach = 3.8): boolean {
    const px = this.moveState.x;
    const py = this.moveState.y;
    const aimAngle = this.lockedTargetAngle ?? this.pAngle;
    let parried = false;

    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active || p.fromPlayer) continue;
      const res = tryDeflectProjectile(
        p.x,
        p.y,
        p.z,
        p.vx,
        p.vy,
        p.damage,
        px,
        py,
        this.pAngle,
        aimAngle,
        this.lockedTargetZ,
        maxReach
      );
      if (!res) continue;

      p.fromPlayer = true;
      p.vx = res.vx;
      p.vy = res.vy;
      p.vz = res.vz;
      p.damage = res.damage;
      p.life = 3.0;
      p.x += Math.cos(aimAngle) * 0.25;
      p.y += Math.sin(aimAngle) * 0.25;
      this.spawnBurst(p.x, p.y, p.z, 10, packRgba(72, 232, 255), 4.6);
      parried = true;
    }

    if (parried) {
      audio.playParry();
      this.pickupFlash = Math.max(this.pickupFlash, 0.28);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.035);
    }
    return parried;
  }

  private castHitscanPellet(angle: number, damage: number, knockback: number, sparkColor: number): boolean {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const px = this.moveState.x;
    const py = this.moveState.y;

    const maxHitDist = this.bossEnemy && !this.bossEnemy.corpse ? 24 : MAX_RENDER_DIST + 0.5;
    let bestDist = maxHitDist;
    let hitEnemy: Enemy | null = null;
    let hitBarrel: WorldItem | null = null;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active || e.corpse || e.hp <= 0) continue;
      const ex = e.x - px;
      const ey = e.y - py;
      const proj = ex * dx + ey * dy;
      if (proj <= 0.1 || proj >= bestDist) continue;
      const perpSq = ex * ex + ey * ey - proj * proj;
      const hitRad = e.radius * 1.25;
      if (
        perpSq <= hitRad * hitRad &&
        hasLineOfSight(this.sector.grid, this.sector.width, this.sector.height, px, py, e.x, e.y)
      ) {
        bestDist = proj;
        hitEnemy = e;
        hitBarrel = null;
      }
    }

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active || it.kind !== 'barrel') continue;
      const bx = it.x - px;
      const by = it.y - py;
      const proj = bx * dx + by * dy;
      if (proj <= 0.1 || proj >= bestDist) continue;
      const perpSq = bx * bx + by * by - proj * proj;
      if (
        perpSq <= 0.14 &&
        hasLineOfSight(this.sector.grid, this.sector.width, this.sector.height, px, py, it.x, it.y)
      ) {
        bestDist = proj;
        hitBarrel = it;
        hitEnemy = null;
      }
    }

    if (hitEnemy) {
      this.damageEnemy(hitEnemy, damage, dx * knockback, dy * knockback);
      return true;
    }

    if (hitBarrel) {
      hitBarrel.hp -= damage;
      hitBarrel.hitFlash = 0.08;
      this.spawnBurst(hitBarrel.x, hitBarrel.y, hitBarrel.z + 0.35, 5, packRgba(120, 255, 90), 2.5);
      if (hitBarrel.hp <= 0) {
        this.detonateBarrel(hitBarrel);
      }
      return true;
    }

    return false;
  }

  private damageEnemy(e: Enemy, damage: number, kx: number, ky: number) {
    if (!e.active || e.corpse || e.hp <= 0) return;
    const shieldRes = applyDamageWithShield(e, damage);
    e.hitFlashTimer = 0.06;
    e.vx += kx * (e.shieldHp > 0 ? 0.35 : 1);
    e.vy += ky * (e.shieldHp > 0 ? 0.35 : 1);
    this.spawnBurst(e.x, e.y, e.z + 0.45, 8, packRgba(210, 24, 28), 3.4);

    if (shieldRes.shieldBroken) {
      this.bannerText = '¡BARRERA ABISAL DESTROZADA!';
      this.bannerTimer = 2.0;
      audio.playShieldBreak();
      e.state = 'recover';
      e.stateTimer = 1.1;
      e.hasAttackToken = false;
    }

    const isBoss =
      e.kind === 'cyberdemon' || e.kind === 'succubus' || e.kind === 'helllord' || e.kind === 'v2';
    if (e.hp <= 0) {
      e.hp = 0;
      e.state = 'ko';
      e.koTimer = 0;
      e.hasAttackToken = false;
      this.hitstopTimer = Math.max(this.hitstopTimer, isBoss ? 0.11 : 0.045);
      this.trauma = Math.min(1, this.trauma + (isBoss ? 0.75 : 0.25));
      this.spawnBurst(e.x, e.y, e.z + 0.45, isBoss ? 32 : 16, packRgba(225, 30, 34), 5.2);
      audio.playKill(e.kind);
      if (isBoss) {
        this.refreshActiveBoss();
        this.syncRenderResolution();
      }
      if (shouldUnlockDebugOnBossKill(isBoss, this.sector.exitRequiresBoss, this.exitUnlocked, this.dlcMode)) {
        this.exitUnlocked = true;
        this.debugUnlocked = true;
        this.debugMode = true;
        this.moveState.dashCooldown = -1.1;
        this.syncRenderResolution();
        try {
          if (typeof window !== 'undefined') {
            window.localStorage?.setItem('inferno160_debug_unlocked', '1');
          }
        } catch {
          // Ignore storage access errors
        }
        const revealLista = shouldRevealListaEasterEgg(e.kind, this.dlcMode, this.usedRunCheats);
        if (revealLista) {
          this.v2EasterEgg = true;
          this.bannerText = '¡V2 DESTRUIDO! EASTER EGG: ESCRIBE "lista" PARA VER LOS CHEATS';
          this.bannerTimer = 6.5;
        } else {
          this.bannerText =
            e.kind === 'v2'
              ? '¡V2 DESTRUIDO · MODO DEBUG DESBLOQUEADO!'
              : e.kind === 'succubus'
              ? '¡SÚCUBO REINA CAÍDA · MODO DEBUG DESBLOQUEADO!'
              : '¡CYBERDEMON CAÍDO · MODO DEBUG DESBLOQUEADO!';
          this.bannerTimer = 3.8;
        }
        audio.playExitOpen();
        audio.playDebugUnlock();
        this.emitHud(true);
      } else if (isBoss && this.dlcMode) {
        this.bannerText =
          e.kind === 'v2'
            ? '¡V2 DESTRUIDO!'
            : e.kind === 'helllord'
            ? '¡SEÑOR DEL INFIERNO DERROTADO!'
            : e.kind === 'succubus'
            ? '¡SÚCUBO REINA DERROTADA!'
            : '¡CYBERDEMON DERROTADO!';
        this.bannerTimer = 2.4;
      } else if (e.kind === 'v2') {
        if (shouldRevealListaEasterEgg(e.kind, this.dlcMode, this.usedRunCheats)) {
          this.v2EasterEgg = true;
          this.bannerText = '¡V2 DESTRUIDO! EASTER EGG: ESCRIBE "lista" PARA VER LOS CHEATS';
          this.bannerTimer = 6.5;
        } else {
          this.bannerText = '¡V2 DERROTADO!';
          this.bannerTimer = 2.6;
        }
        this.emitHud(true);
      }
    }
  }

  private detonateBarrel(barrel: WorldItem) {
    if (!barrel.active) return;
    barrel.active = false;
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
    this.trauma = Math.min(1, this.trauma + 0.85);
    audio.playExplosion();
    this.spawnBurst(barrel.x, barrel.y, barrel.z + 0.45, 26, packRgba(255, 165, 38), 6.2);
    this.spawnBurst(barrel.x, barrel.y, barrel.z + 0.55, 12, packRgba(110, 255, 85), 4.5);

    const blastRad = 3.1;
    for (const e of this.enemies) {
      if (!e.active || e.corpse || e.hp <= 0) continue;
      const dist = Math.hypot(e.x - barrel.x, e.y - barrel.y);
      if (dist < blastRad) {
        const falloff = 1 - dist / blastRad;
        const dx = (e.x - barrel.x) / Math.max(0.2, dist);
        const dy = (e.y - barrel.y) / Math.max(0.2, dist);
        this.damageEnemy(e, Math.round(135 * falloff), dx * 7, dy * 7);
      }
    }

    for (const other of this.items) {
      if (other.active && other.kind === 'barrel' && other.id !== barrel.id) {
        if (Math.hypot(other.x - barrel.x, other.y - barrel.y) < 2.6) {
          this.detonateBarrel(other);
        }
      }
    }

    const pDist = Math.hypot(this.moveState.x - barrel.x, this.moveState.y - barrel.y);
    if (pDist < 2.2) {
      this.damagePlayer(Math.round(28 * (1 - pDist / 2.2)));
    }
  }

  private damagePlayer(rawAmount: number) {
    if (this.godMode || this.deathBeatTimer > 0 || this.phase !== 'playing') return;
    if (this.dashIframeTimer > 0) {
      this.pickupFlash = Math.max(this.pickupFlash, 0.22);
      if (this.dashIframeFeedbackGuard <= 0) {
        audio.playParry();
        this.dashIframeFeedbackGuard = 0.22;
      }
      return;
    }
    const res = applyDamageWithArmor(this.hp, this.armor, rawAmount, this.superArmor);
    this.hp = res.hp;
    this.armor = res.armor;
    this.hurtFlash = Math.min(1, this.hurtFlash + 0.65);
    this.trauma = Math.min(1, this.trauma + 0.5);
    this.faceMood = this.hp <= 0 ? 'dead' : 'pain';
    this.faceMoodTimer = 0.75;
    audio.playPlayerHurt();

    if (this.hp <= 0) {
      this.hp = 0;
      this.deathBeatTimer = 0.55;
    }
  }

  private updateItems(dt: number) {
    const px = this.moveState.x;
    const py = this.moveState.y;
    const maxItemDistSq = MAX_RENDER_DIST * MAX_RENDER_DIST;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active) continue;
      if (it.hitFlash > 0) it.hitFlash = Math.max(0, it.hitFlash - dt);
      if (it.kind === 'barrel') continue;

      const dx = it.x - px;
      const dy = it.y - py;
      const distSq = dx * dx + dy * dy;
      if (distSq > maxItemDistSq) continue;
      if (distSq < 0.78 * 0.78 && Math.abs(it.z - this.moveState.z) < 0.85) {
        let picked = false;
        switch (it.kind) {
          case 'medkit':
            if (this.hp < this.maxHp) {
              this.hp = Math.min(this.maxHp, this.hp + 30);
              picked = true;
            }
            break;
          case 'armor':
            if (this.armor < this.maxArmor) {
              this.armor = Math.min(this.maxArmor, this.armor + (this.superArmor ? 50 : 40));
              picked = true;
            }
            break;
          case 'shells':
            if (this.jojoMode) break;
            this.ammo.shells += 12;
            picked = true;
            break;
          case 'bullets':
            if (this.jojoMode) break;
            this.ammo.bullets += 30;
            picked = true;
            break;
          case 'cells':
            if (this.jojoMode) break;
            this.ammo.cells += 24;
            picked = true;
            break;
          case 'chaingun':
            if (this.jojoMode) break;
            this.unlockedWeapons[3] = true;
            this.ammo.bullets += 45;
            this.weapon = 3;
            this.bannerText = 'CHAINGUN OBTENIDA';
            this.bannerTimer = 1.8;
            picked = true;
            break;
          case 'plasma':
            if (this.jojoMode) break;
            this.unlockedWeapons[4] = true;
            this.ammo.cells += 35;
            this.weapon = 4;
            this.bannerText = 'CAÑÓN DE PLASMA OBTENIDO';
            this.bannerTimer = 1.8;
            picked = true;
            break;
        }
        if (picked) {
          it.active = false;
          this.pickupFlash = 0.6;
          this.faceMood = 'grin';
          this.faceMoodTimer = 0.5;
          audio.playPickup();
        }
      }
    }
  }

  private updateEnemies(dt: number) {
    const px = this.moveState.x;
    const py = this.moveState.y;
    const pz = this.moveState.z;

    // 1 Shared Socialist CPU AI Brain governs the entire monster horde in O(1) per frame
    const hiveRes = stepSharedHiveBrain(
      this.enemies,
      px,
      py,
      pz,
      this.sector.grid,
      this.sector.width,
      this.sector.height,
      this.hiveCursor,
      this.activeEnemyProjectiles,
      MAX_ATTACK_TOKENS
    );
    this.hiveCursor = hiveRes.nextCursor;
    if (hiveRes.telegraphedKind) {
      audio.playTelegraph(hiveRes.telegraphedKind);
    }

    const normalSleepDistSq = MAX_ACTIVE_WORLD_DIST * MAX_ACTIVE_WORLD_DIST;
    const timeSliceSwarm = hiveRes.nearCount > 4;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active || e.corpse) continue;

      if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);

      if (e.state === 'ko') {
        e.koTimer += dt;
        const res = moveWithWallSlide(
          e.x,
          e.y,
          e.vx * dt,
          e.vy * dt,
          e.radius,
          this.sector.grid,
          this.sector.width,
          this.sector.height,
          this.sector.elevations,
          e.z,
          0.42
        );
        e.x = res.x;
        e.y = res.y;
        e.z = getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, e.x, e.y);
        e.vx *= Math.exp(-8 * dt);
        e.vy *= Math.exp(-8 * dt);
        if (e.koTimer >= 0.3) {
          e.corpse = true;
        }
        continue;
      }

      if (Math.abs(e.vx) > 0.05 || Math.abs(e.vy) > 0.05) {
        const kRes = moveWithWallSlide(
          e.x,
          e.y,
          e.vx * dt,
          e.vy * dt,
          e.radius,
          this.sector.grid,
          this.sector.width,
          this.sector.height,
          this.sector.elevations,
          e.z,
          0.42
        );
        e.x = kRes.x;
        e.y = kRes.y;
        const kGroundZ = getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, e.x, e.y);
        e.z =
          e.kind === 'succubus'
            ? kGroundZ + 0.46 + Math.sin(e.animPhase * 0.72) * 0.28
            : e.kind === 'v2'
            ? kGroundZ + 0.36 + Math.sin(e.animPhase * 1.25) * 0.16
            : e.kind === 'helllord'
            ? kGroundZ + 0.42 + Math.sin(e.animPhase * 1.1) * 0.16
            : kGroundZ;
        e.vx *= Math.exp(-9 * dt);
        e.vy *= Math.exp(-9 * dt);
      }

      const dx = px - e.x;
      const dy = py - e.y;
      const distSq = dx * dx + dy * dy;
      const isBoss =
        e.kind === 'cyberdemon' || e.kind === 'succubus' || e.kind === 'helllord' || e.kind === 'v2';
      if (!isBoss && distSq > normalSleepDistSq) {
        // Beyond MAX_ACTIVE_WORLD_DIST nothing exists: zero thinking, collision, or animation work
        continue;
      }

      if (e.kind === 'v2') {
        e.animPhase += dt * 11.5;
        if ((e.dashTimer ?? 0) > 0) {
          e.dashTimer = Math.max(0, (e.dashTimer ?? 0) - dt);
        }
        if ((e.teleportCooldown ?? 0) > 0) {
          e.teleportCooldown = Math.max(0, (e.teleportCooldown ?? 0) - dt);
        }
        const groundZ = getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, e.x, e.y);
        e.z = groundZ + 0.38 + Math.sin(e.animPhase * 1.25) * 0.16;
        if (
          e.state === 'chase' &&
          (e.teleportCooldown ?? 0) <= 0 &&
          e.cachedSight &&
          distSq >= 4.2 * 4.2 &&
          distSq <= 16 * 16
        ) {
          this.triggerV2TeleportDash(e, px, py);
        }
      } else if (e.kind === 'succubus') {
        e.animPhase += dt * 9.8;
        const groundZ = getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, e.x, e.y);
        e.z = groundZ + 0.46 + Math.sin(e.animPhase * 0.72) * 0.28;
        const shieldStep = stepSuccubusShield(e, dt);
        if (shieldStep.event === 'activated') {
          this.bannerText = '¡BARRERA ABISAL ACTIVA · RÓMPELA!';
          this.bannerTimer = 2.4;
          audio.playShieldActivate();
        } else if (shieldStep.event === 'regenerated') {
          this.bannerText = `¡SÚCUBO REGENERA +${shieldStep.healAmount} PS!`;
          this.bannerTimer = 2.4;
          audio.playShieldRegen();
        }
      } else if (e.kind === 'helllord') {
        e.animPhase += dt * 7.2;
        const groundZ = getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, e.x, e.y);
        e.z = groundZ + 0.42 + Math.sin(e.animPhase * 1.1) * 0.16;
      }

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const dist = Math.sqrt(distSq);
          const nx = dist > 0.001 ? dx / dist : 1;
          const ny = dist > 0.001 ? dy / dist : 0;
          this.executeEnemyAttack(e, nx, ny, dist);
          e.hasAttackToken = false;
          e.state = 'recover';
          const enragedBoss = isBoss && e.hp <= e.maxHp * 0.5;
          const cdMult = isBoss ? getClicheBossCooldownMultiplier(this.dlcMode, this.dlcRound) : 1;
          e.stateTimer =
            e.kind === 'v2'
              ? (enragedBoss ? 0.28 : 0.34) * cdMult
              : e.kind === 'helllord'
              ? (enragedBoss ? 0.28 : 0.36) * cdMult
              : e.kind === 'succubus'
              ? (enragedBoss ? 0.22 : 0.28) * cdMult
              : isBoss
              ? (enragedBoss ? 0.28 : 0.36) * cdMult
              : e.kind === 'pinky'
              ? 0.45
              : 0.55;
          e.attackCooldown =
            e.kind === 'v2'
              ? (enragedBoss ? 1.05 : 1.32) * cdMult
              : e.kind === 'helllord'
              ? (enragedBoss ? 1.05 : 1.35) * cdMult
              : e.kind === 'succubus'
              ? (enragedBoss ? 0.85 : 1.1) * cdMult
              : isBoss
              ? (enragedBoss ? 1.0 : 1.35) * cdMult
              : e.kind === 'baron'
              ? 1.8
              : e.kind === 'imp'
              ? 1.55
              : 1.4;
        }
        continue;
      }

      if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'chase';
        }
        continue;
      }

      if (!e.cachedSight) {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.strafeDir *= -1;
          e.stateTimer = 1.4 + Math.random();
        }
      }

      // Glide along cached steering from the shared brain; time-slice collisions in heavy swarms
      if (e.steerX !== 0 || e.steerY !== 0) {
        if (!isBoss && timeSliceSwarm && (i & 1) !== this.frameParity) {
          continue;
        }
        const moveDt = !isBoss && timeSliceSwarm ? dt * 2 : dt;
        const moveGroundZ = getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, e.x, e.y);
        const res = moveWithWallSlide(
          e.x,
          e.y,
          e.steerX * moveDt,
          e.steerY * moveDt,
          e.radius,
          this.sector.grid,
          this.sector.width,
          this.sector.height,
          this.sector.elevations,
          e.kind === 'succubus' || e.kind === 'helllord' || e.kind === 'v2' ? moveGroundZ : e.z,
          0.42
        );
        if (res.collided) e.strafeDir *= -1;
        e.x = res.x;
        e.y = res.y;
        const nextGroundZ = getGroundElevation(this.sector.elevations, this.sector.width, this.sector.height, e.x, e.y);
        if (e.kind === 'v2') {
          e.z = nextGroundZ + 0.36 + Math.sin(e.animPhase * 1.25) * 0.16;
        } else if (e.kind === 'succubus') {
          e.z = nextGroundZ + 0.46 + Math.sin(e.animPhase * 0.72) * 0.28;
        } else if (e.kind === 'helllord') {
          e.z = nextGroundZ + 0.42 + Math.sin(e.animPhase * 1.1) * 0.16;
        } else {
          e.z = nextGroundZ;
          e.animPhase += moveDt * 7.5;
        }
      }
    }
  }

  private triggerV2TeleportDash(e: Enemy, playerX: number, playerY: number, force = false) {
    if (!force && (e.teleportCooldown ?? 0) > 0) return;
    const enraged = e.hp <= e.maxHp * 0.5;
    const spot = computeV2TeleportSpot(
      e.x,
      e.y,
      playerX,
      playerY,
      e.strafeDir,
      this.sector.grid,
      this.sector.width,
      this.sector.height,
      this.sector.elevations,
      e.radius
    );
    if (!spot) {
      const dx = playerX - e.x;
      const dy = playerY - e.y;
      const d = Math.max(0.01, Math.hypot(dx, dy));
      e.dashTimer = 0.28;
      e.vx = (-dy / d) * e.strafeDir * 10.5;
      e.vy = (dx / d) * e.strafeDir * 10.5;
      e.teleportCooldown = enraged ? 1.35 : 1.85;
      e.attackCooldown = Math.max(e.attackCooldown, enraged ? 0.38 : 0.48);
      return;
    }
    e.x = spot.x;
    e.y = spot.y;
    e.z = spot.z + 0.42;
    e.strafeDir *= -1;
    const dx = playerX - e.x;
    const dy = playerY - e.y;
    const d = Math.max(0.01, Math.hypot(dx, dy));
    e.vx = (-dy / d) * e.strafeDir * 8.5;
    e.vy = (dx / d) * e.strafeDir * 8.5;
    e.dashTimer = 0.34;
    e.hitFlashTimer = 0.14;
    e.teleportCooldown = enraged ? 1.55 : 2.15;
    e.attackCooldown = Math.max(e.attackCooldown, enraged ? 0.42 : 0.55);
    this.trauma = Math.min(1, this.trauma + 0.14);
    audio.playDash();
  }

  private executeEnemyAttack(e: Enemy, nx: number, ny: number, dist: number) {
    if (e.kind === 'pinky') {
      if (dist < 1.75 && Math.abs(e.z - this.moveState.z) < 0.75) {
        this.damagePlayer(10);
      }
      return;
    }

    const startZ =
      e.kind === 'cyberdemon'
        ? e.z + 0.95
        : e.kind === 'succubus'
        ? e.z + 0.85
        : e.kind === 'helllord' || e.kind === 'v2'
        ? e.z + 0.92
        : e.z + 0.5;
    const targetZ = this.moveState.z + 0.38;
    const baseAng = Math.atan2(ny, nx);

    const bossDmgMult = getBossDamageMultiplier(e.kind, this.dlcMode, this.dlcRound);
    const r15Lite = this.dlcMode && bossDmgMult < 1;
    const isClichePrecisionRound =
      this.dlcMode && (this.dlcRound === 5 || this.dlcRound === 10 || this.dlcRound === 15 || this.dlcRound === 20);
    const bossLeadFactor = isClichePrecisionRound ? 0.9 : 0.65;

    if (e.kind === 'v2') {
      const enraged = e.hp <= e.maxHp * 0.5;
      const pattern = e.attackPattern % 3;
      e.strafeDir *= -1;

      if (dist < 2.65 && Math.abs(e.z - this.moveState.z) < 1.45) {
        e.attackPattern = 1;
        this.damagePlayer(Math.round((enraged ? 26 : 22) * bossDmgMult));
        this.moveState.vx += nx * 13.0;
        this.moveState.vy += ny * 13.0;
        this.moveState.vz = Math.max(this.moveState.vz, 4.8);
        this.triggerV2TeleportDash(e, this.moveState.x, this.moveState.y, true);
        this.trauma = Math.min(1, this.trauma + 0.7);
        audio.playExplosion();
        return;
      }

      if (pattern === 0) {
        // 6-7 pellet shotgun spread with nerfed speed, damage & accuracy
        const spd = enraged ? 13.6 : 12.0;
        const jitter = (Math.random() - 0.5) * 0.20;
        const leadAng =
          computePredictiveAimAngle(
            e.x,
            e.y,
            this.moveState.x,
            this.moveState.y,
            this.moveState.vx,
            this.moveState.vy,
            spd,
            0.14,
            0.20
          ) + jitter;
        const vz = ((targetZ - startZ) / Math.max(1, dist)) * spd;
        const spread = enraged
          ? [-0.44, -0.29, -0.15, 0, 0.15, 0.29, 0.44]
          : [-0.38, -0.24, -0.09, 0.09, 0.24, 0.38];
        const dmg = Math.max(1, Math.round((enraged ? 13 : 11) * bossDmgMult));
        for (let oi = 0; oi < spread.length; oi++) {
          const ang = leadAng + spread[oi];
          this.spawnProjectile(
            false,
            'fireball',
            e.x + nx * 0.65,
            e.y + ny * 0.65,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vz,
            dmg
          );
        }
        e.dashTimer = 0.28;
        e.vx = -ny * e.strafeDir * 10.0;
        e.vy = nx * e.strafeDir * 10.0;
      } else if (pattern === 1) {
        // 4-shot plasma burst with nerfed speed, damage & accuracy
        const spd = enraged ? 14.8 : 13.2;
        const jitter = (Math.random() - 0.5) * 0.18;
        const leadAng =
          computePredictiveAimAngle(
            e.x,
            e.y,
            this.moveState.x,
            this.moveState.y,
            this.moveState.vx,
            this.moveState.vy,
            spd,
            0.16,
            0.20
          ) + jitter;
        const vz = ((targetZ - startZ) / Math.max(1, dist)) * spd;
        const offsets = [-0.21, -0.07, 0.07, 0.21];
        const dmg = Math.max(1, Math.round((enraged ? 14 : 12) * bossDmgMult));
        for (let oi = 0; oi < offsets.length; oi++) {
          const ang = leadAng + offsets[oi];
          this.spawnProjectile(
            false,
            'plasma',
            e.x + nx * 0.65,
            e.y + ny * 0.65,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vz,
            dmg
          );
        }
        e.dashTimer = 0.3;
        e.vx = -ny * e.strafeDir * 10.8;
        e.vy = nx * e.strafeDir * 10.8;
      } else {
        // Wing overdrive: fireball ring + twin wide-spread rockets + short lateral TP-dash
        const spd = enraged ? 12.6 : 11.2;
        const count = enraged ? 10 : 8;
        const vzRing = ((targetZ - startZ) / Math.max(1, dist)) * spd * 0.65;
        const ringDmg = Math.max(1, Math.round((enraged ? 12 : 10) * bossDmgMult));
        for (let k = 0; k < count; k++) {
          const ang = baseAng + (k * Math.PI * 2) / count;
          this.spawnProjectile(
            false,
            'fireball',
            e.x + Math.cos(ang) * 0.65,
            e.y + Math.sin(ang) * 0.65,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vzRing,
            ringDmg
          );
        }
        const rSpd = enraged ? 13.6 : 12.0;
        const rJitter = (Math.random() - 0.5) * 0.20;
        const rLeadAng =
          computePredictiveAimAngle(
            e.x,
            e.y,
            this.moveState.x,
            this.moveState.y,
            this.moveState.vx,
            this.moveState.vy,
            rSpd,
            0.14,
            0.20
          ) + rJitter;
        const rVz = ((targetZ - startZ) / Math.max(1, dist)) * rSpd;
        const rocketDmg = Math.max(1, Math.round((enraged ? 15 : 13) * bossDmgMult));
        for (const rOff of [-0.22, 0.22]) {
          const rAng = rLeadAng + rOff;
          this.spawnProjectile(
            false,
            'rocket',
            e.x + nx * 0.65,
            e.y + ny * 0.65,
            startZ,
            Math.cos(rAng) * rSpd,
            Math.sin(rAng) * rSpd,
            rVz,
            rocketDmg
          );
        }
        this.triggerV2TeleportDash(e, this.moveState.x, this.moveState.y);
      }
      this.trauma = Math.min(1, this.trauma + 0.32);
      audio.playShot(4, true);
      return;
    }

    if (e.kind === 'helllord') {
      const enraged = e.hp <= e.maxHp * 0.5;
      const pattern = e.attackPattern % 3;
      e.strafeDir *= -1;

      if (dist < 3.25 && Math.abs(e.z - this.moveState.z) < 1.35) {
        e.attackPattern = 1;
        this.damagePlayer(Math.round((enraged ? 26 : 22) * bossDmgMult));
        this.moveState.vx += nx * 13.0;
        this.moveState.vy += ny * 13.0;
        this.moveState.vz = Math.max(this.moveState.vz, 4.8);
        this.trauma = Math.min(1, this.trauma + 0.75);
        audio.playExplosion();
        return;
      }

      if (pattern === 0 || pattern === 1) {
        const spd = enraged ? 11.4 : 10.0;
        const leadT = Math.min(0.68, dist / spd);
        const leadAng = computePredictiveAimAngle(
          e.x,
          e.y,
          this.moveState.x,
          this.moveState.y,
          this.moveState.vx,
          this.moveState.vy,
          spd,
          bossLeadFactor,
          0.68
        );
        const aimZ = targetZ + Math.max(-0.35, Math.min(0.55, this.moveState.vz * leadT * 0.28));
        const vz = ((aimZ - startZ) / Math.max(1, dist)) * spd;
        const spread = isClichePrecisionRound
          ? enraged
            ? [-0.26, -0.13, 0, 0.13, 0.26]
            : [-0.20, -0.10, 0, 0.10, 0.20]
          : enraged
          ? [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45]
          : [-0.36, -0.18, 0, 0.18, 0.36];
        const dmg = Math.round((enraged ? 14 : 12) * bossDmgMult);
        for (let oi = 0; oi < spread.length; oi++) {
          const ang = leadAng + spread[oi];
          this.spawnProjectile(
            false,
            'fireball',
            e.x + nx * 0.72,
            e.y + ny * 0.72,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vz,
            dmg
          );
        }
      } else {
        const spd = enraged ? 10.6 : 9.4;
        const count = enraged ? 10 : 8;
        const vzRing = ((targetZ - startZ) / Math.max(1, dist)) * spd * 0.65;
        const ringDmg = Math.round(12 * bossDmgMult);
        for (let k = 0; k < count; k++) {
          const ang = baseAng + (k * Math.PI * 2) / count;
          this.spawnProjectile(
            false,
            'fireball',
            e.x + Math.cos(ang) * 0.72,
            e.y + Math.sin(ang) * 0.72,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vzRing,
            ringDmg
          );
        }
        const rSpd = enraged ? 11.2 : 9.8;
        const leadT = Math.min(0.68, dist / rSpd);
        const rLeadAng = computePredictiveAimAngle(
          e.x,
          e.y,
          this.moveState.x,
          this.moveState.y,
          this.moveState.vx,
          this.moveState.vy,
          rSpd,
          bossLeadFactor,
          0.68
        );
        const aimZ = targetZ + Math.max(-0.35, Math.min(0.55, this.moveState.vz * leadT * 0.28));
        const rVz = ((aimZ - startZ) / Math.max(1, dist)) * rSpd;
        this.spawnProjectile(
          false,
          'rocket',
          e.x + nx * 0.72,
          e.y + ny * 0.72,
          startZ,
          Math.cos(rLeadAng) * rSpd,
          Math.sin(rLeadAng) * rSpd,
          rVz,
          Math.round((enraged ? 15 : 13) * bossDmgMult)
        );
        e.vx = -ny * e.strafeDir * 7.5;
        e.vy = nx * e.strafeDir * 7.5;
      }
      this.trauma = Math.min(1, this.trauma + 0.3);
      audio.playShot(2, true);
      return;
    }

    if (e.kind === 'succubus') {
      // Close-range crimson whip lash if player gets too close
      if (dist < 2.65 && Math.abs(e.z - this.moveState.z) < 1.1) {
        this.damagePlayer(Math.max(1, Math.round(22 * bossDmgMult)));
        this.moveState.vx += nx * 13.0;
        this.moveState.vy += ny * 13.0;
        this.moveState.vz = Math.max(this.moveState.vz, 4.6);
        this.trauma = Math.min(1, this.trauma + 0.75);
        audio.playExplosion();
        return;
      }

      const enraged = e.hp <= e.maxHp * 0.5;
      const pattern = e.attackPattern % 3;
      e.strafeDir *= -1;

      if (pattern === 0) {
        // Precision predictive crimson fan
        const spd = enraged ? 11.2 : 9.8;
        const leadT = Math.min(0.65, dist / spd);
        const leadAng = computePredictiveAimAngle(
          e.x,
          e.y,
          this.moveState.x,
          this.moveState.y,
          this.moveState.vx,
          this.moveState.vy,
          spd,
          bossLeadFactor,
          0.65
        );
        const aimZ = targetZ + Math.max(-0.35, Math.min(0.55, this.moveState.vz * leadT * 0.28));
        const vz = ((aimZ - startZ) / Math.max(1, dist)) * spd;
        const offsets = r15Lite
          ? SUCCUBUS_FAN_R15
          : isClichePrecisionRound
          ? SUCCUBUS_FAN_ACCURATE
          : enraged
          ? SUCCUBUS_FAN_ENRAGED
          : SUCCUBUS_FAN_NORMAL;
        const dmg = Math.max(1, Math.round((enraged ? 17 : 15) * bossDmgMult));
        for (let oi = 0; oi < offsets.length; oi++) {
          const ang = leadAng + offsets[oi];
          this.spawnProjectile(
            false,
            'heart_orb',
            e.x + nx * 0.65,
            e.y + ny * 0.65,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vz,
            dmg
          );
        }
        // Aerial wing-flap swoop glide while firing fan
        e.vx = -ny * e.strafeDir * 4.8;
        e.vy = nx * e.strafeDir * 4.8;
      } else if (pattern === 1) {
        // Dual flanking pincer streams with tight predictive lead
        const spd = enraged ? 11.6 : 10.2;
        const leadT = Math.min(0.65, dist / spd);
        const aimZ = targetZ + Math.max(-0.35, Math.min(0.55, this.moveState.vz * leadT * 0.28));
        const perpX = -ny * 0.55;
        const perpY = nx * 0.55;
        const pincerOffsets = isClichePrecisionRound ? SUCCUBUS_PINCER_ACCURATE : SUCCUBUS_PINCER_OFFSETS;
        const dmg = Math.max(1, Math.round((enraged ? 16 : 14) * bossDmgMult));
        for (const side of [-1, 1]) {
          const ox = e.x + nx * 0.5 + perpX * side;
          const oy = e.y + ny * 0.5 + perpY * side;
          const leadAng = computePredictiveAimAngle(
            ox,
            oy,
            this.moveState.x,
            this.moveState.y,
            this.moveState.vx,
            this.moveState.vy,
            spd,
            bossLeadFactor,
            0.65
          );
          const vz = ((aimZ - startZ) / Math.max(1, dist)) * spd;
          for (let oi = 0; oi < pincerOffsets.length; oi++) {
            const ang = leadAng + pincerOffsets[oi];
            this.spawnProjectile(
              false,
              'heart_orb',
              ox,
              oy,
              startZ,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd,
              vz,
              dmg
            );
          }
        }
      } else {
        // Radial orb ring + accurate twin predictive center orb burst
        const spd = enraged ? 10.8 : 9.4;
        const count = r15Lite ? 6 : enraged ? 8 : 6;
        const vz = ((targetZ - startZ) / Math.max(1, dist)) * spd * 0.6;
        const dmg = Math.max(1, Math.round(15 * bossDmgMult));
        for (let k = 0; k < count; k++) {
          const ang = baseAng + (k * Math.PI * 2) / count;
          this.spawnProjectile(
            false,
            'heart_orb',
            e.x + Math.cos(ang) * 0.65,
            e.y + Math.sin(ang) * 0.65,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vz,
            dmg
          );
        }
        if (isClichePrecisionRound) {
          const aimSpd = enraged ? 11.8 : 10.4;
          const leadT = Math.min(0.65, dist / aimSpd);
          const leadAng = computePredictiveAimAngle(
            e.x,
            e.y,
            this.moveState.x,
            this.moveState.y,
            this.moveState.vx,
            this.moveState.vy,
            aimSpd,
            bossLeadFactor,
            0.65
          );
          const aimZ = targetZ + Math.max(-0.35, Math.min(0.55, this.moveState.vz * leadT * 0.28));
          const aimVz = ((aimZ - startZ) / Math.max(1, dist)) * aimSpd;
          for (const off of [-0.04, 0.04]) {
            const ang = leadAng + off;
            this.spawnProjectile(
              false,
              'heart_orb',
              e.x + nx * 0.65,
              e.y + ny * 0.65,
              startZ,
              Math.cos(ang) * aimSpd,
              Math.sin(ang) * aimSpd,
              aimVz,
              dmg
            );
          }
        }
        e.vx = -ny * e.strafeDir * 8.0;
        e.vy = nx * e.strafeDir * 8.0;
      }
      this.trauma = Math.min(1, this.trauma + 0.28);
      audio.playShot(4, true);
      return;
    }

    if (e.kind === 'cyberdemon') {
      // Close-range seismic stomp if player gets within hug range
      if (dist < 2.65 && Math.abs(e.z - this.moveState.z) < 1.1) {
        this.damagePlayer(Math.max(1, Math.round(24 * bossDmgMult)));
        this.moveState.vx += nx * 12.5;
        this.moveState.vy += ny * 12.5;
        this.moveState.vz = Math.max(this.moveState.vz, 4.8);
        this.trauma = Math.min(1, this.trauma + 0.8);
        audio.playExplosion();
        return;
      }

      const enraged = e.hp <= e.maxHp * 0.5;
      const fanMode = (e.animPhase | 0) % 2 === 0;
      e.strafeDir *= -1;
      if (fanMode) {
        const spd = enraged ? 10.4 : 9.2;
        const leadT = Math.min(0.68, dist / spd);
        const leadAng = computePredictiveAimAngle(
          e.x,
          e.y,
          this.moveState.x,
          this.moveState.y,
          this.moveState.vx,
          this.moveState.vy,
          spd,
          bossLeadFactor,
          0.68
        );
        const aimZ = targetZ + Math.max(-0.35, Math.min(0.55, this.moveState.vz * leadT * 0.28));
        const vz = ((aimZ - startZ) / Math.max(1, dist)) * spd;
        const offsets = r15Lite
          ? CYBER_FAN_R15
          : isClichePrecisionRound
          ? CYBER_FAN_ACCURATE
          : enraged
          ? CYBER_FAN_ENRAGED
          : CYBER_FAN_NORMAL;
        const dmg = Math.max(1, Math.round((enraged ? 16 : 14) * bossDmgMult));
        for (let oi = 0; oi < offsets.length; oi++) {
          const ang = leadAng + offsets[oi];
          this.spawnProjectile(
            false,
            'rocket',
            e.x + nx * 0.7,
            e.y + ny * 0.7,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vz,
            dmg
          );
        }
      } else {
        // Predictive lead-aimed triple rocket salvo
        const spd = enraged ? 11.0 : 9.8;
        const leadT = Math.min(0.68, dist / spd);
        const leadAng = computePredictiveAimAngle(
          e.x,
          e.y,
          this.moveState.x,
          this.moveState.y,
          this.moveState.vx,
          this.moveState.vy,
          spd,
          bossLeadFactor,
          0.68
        );
        const aimZ = targetZ + Math.max(-0.35, Math.min(0.55, this.moveState.vz * leadT * 0.28));
        const vz = ((aimZ - startZ) / Math.max(1, dist)) * spd;
        const leadOffsets = isClichePrecisionRound ? CYBER_LEAD_ACCURATE : CYBER_LEAD_OFFSETS;
        const dmg = Math.max(1, Math.round((enraged ? 17 : 15) * bossDmgMult));
        for (let oi = 0; oi < leadOffsets.length; oi++) {
          const ang = leadAng + leadOffsets[oi];
          this.spawnProjectile(
            false,
            'rocket',
            e.x + nx * 0.7,
            e.y + ny * 0.7,
            startZ,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd,
            vz,
            dmg
          );
        }
      }
      this.trauma = Math.min(1, this.trauma + 0.28);
      audio.playShot(2, true);
      return;
    }

    if (this.activeEnemyProjectiles >= MAX_ENEMY_PROJECTILES) return;

    if (e.kind === 'trooper') {
      const ang = baseAng + (Math.random() - 0.5) * 0.1;
      const spd = 8.5;
      const vz = ((targetZ - startZ) / Math.max(1, dist)) * spd;
      this.spawnProjectile(false, 'fireball', e.x + nx * 0.3, e.y + ny * 0.3, startZ, Math.cos(ang) * spd, Math.sin(ang) * spd, vz, 6);
    } else if (e.kind === 'imp') {
      const spd = 7.8;
      const vz = ((targetZ - startZ) / Math.max(1, dist)) * spd;
      this.spawnProjectile(false, 'fireball', e.x + nx * 0.35, e.y + ny * 0.35, startZ, Math.cos(baseAng) * spd, Math.sin(baseAng) * spd, vz, 8);
    } else if (e.kind === 'baron') {
      const spd = 8.4;
      const vz = ((targetZ - startZ) / Math.max(1, dist)) * spd;
      for (let oi = 0; oi < BARON_OFFSETS.length; oi++) {
        const ang = baseAng + BARON_OFFSETS[oi];
        this.spawnProjectile(false, 'baron_orb', e.x + nx * 0.4, e.y + ny * 0.4, startZ, Math.cos(ang) * spd, Math.sin(ang) * spd, vz, 10);
      }
    }
  }

  private spawnProjectile(
    fromPlayer: boolean,
    kind: Projectile['kind'],
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    damage: number
  ) {
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) {
        p.active = true;
        p.fromPlayer = fromPlayer;
        p.kind = kind;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.damage = damage;
        p.radius = 0.22;
        p.life = 3.0;
        return;
      }
    }
  }

  private updateProjectiles(dt: number) {
    const px = this.moveState.x;
    const py = this.moveState.y;
    const normalCullSq = MAX_ACTIVE_WORLD_DIST * MAX_ACTIVE_WORLD_DIST;
    const bossCullSq = 28 * 28;
    let enemyProjCount = 0;

    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const dx = p.x - px;
      const dy = p.y - py;
      const distSq = dx * dx + dy * dy;
      if (
        distSq >
        (p.kind === 'nail_ray' || p.kind === 'rocket' || p.kind === 'heart_orb' || (!p.fromPlayer && p.damage >= 14)
          ? bossCullSq
          : normalCullSq)
      ) {
        p.active = false;
        continue;
      }

      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      const outOfBounds = gx < 0 || gy < 0 || gx >= this.sector.width || gy >= this.sector.height;
      const cellIdx = outOfBounds ? 0 : gy * this.sector.width + gx;
      const hitWall = outOfBounds || this.sector.grid[cellIdx] > 0;
      const groundH = outOfBounds ? 0 : this.sector.elevations[cellIdx];
      const ceilH = outOfBounds ? 0 : this.sector.ceilings[cellIdx];
      const roofTopH =
        ceilH > 0
          ? getRoofTopHeight(this.sector.ceilings, this.sector.grid, this.sector.width, this.sector.height, gx, gy)
          : 0;
      const hitRoofSlab = ceilH > 0 && p.z >= ceilH - 0.04 && p.z <= roofTopH + 0.04;

      if (hitWall || hitRoofSlab || p.z < groundH - 0.1) {
        p.active = false;
        const hitX = p.x - p.vx * dt;
        const hitY = p.y - p.vy * dt;
        const hitZ = Math.max(p.z, groundH + 0.1);
        const col =
          p.kind === 'nail_ray'
            ? packRgba(18, 152, 224)
            : p.kind === 'plasma'
            ? packRgba(75, 225, 255)
            : p.kind === 'baron_orb'
            ? packRgba(85, 255, 110)
            : p.kind === 'rocket'
            ? packRgba(255, 155, 38)
            : packRgba(255, 130, 35);
        this.spawnBurst(hitX, hitY, hitZ, p.kind === 'rocket' ? 14 : 6, col, p.kind === 'rocket' ? 4.8 : 3.0);
        if (p.kind === 'rocket') {
          const splashDist = Math.hypot(hitX - this.moveState.x, hitY - this.moveState.y);
          const splashZ = Math.abs(hitZ - (this.moveState.z + 0.4));
          if (splashDist < 1.6 && splashZ < 1.05) {
            const baseSplash = p.fromPlayer ? 10 : Math.round((p.damage * 10) / 14);
            this.damagePlayer(Math.max(1, Math.round(baseSplash * (1 - splashDist / 1.6))));
          }
        }
        continue;
      }

      if (p.fromPlayer) {
        let consumed = false;
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (!e.active || e.corpse || e.hp <= 0) continue;
          if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + p.radius) {
            this.damageEnemy(e, p.damage, p.vx * 0.2, p.vy * 0.2);
            audio.playHit(p.kind === 'nail_ray');
            this.spawnBurst(
              p.x,
              p.y,
              p.z,
              6,
              p.kind === 'nail_ray' ? packRgba(18, 152, 224) : packRgba(90, 235, 255),
              3.2
            );
            p.active = false;
            consumed = true;
            break;
          }
        }
        if (consumed) continue;

        for (let j = 0; j < this.items.length; j++) {
          const it = this.items[j];
          if (it.active && it.kind === 'barrel' && Math.hypot(p.x - it.x, p.y - it.y) < 0.48) {
            it.hp -= p.damage;
            p.active = false;
            if (it.hp <= 0) this.detonateBarrel(it);
            break;
          }
        }
      } else {
        // Player can jump OVER projectiles! Check both XY and Z body overlap!
        const horiz = Math.hypot(p.x - this.moveState.x, p.y - this.moveState.y);
        const vert = Math.abs(p.z - (this.moveState.z + 0.4));
        const hitRad = p.kind === 'rocket' ? 0.5 : 0.42;
        if (horiz < hitRad && vert < (p.kind === 'rocket' ? 0.56 : 0.48)) {
          p.active = false;
          if (p.kind === 'rocket') {
            this.spawnBurst(p.x, p.y, p.z, 14, packRgba(255, 145, 36), 4.6);
            audio.playExplosion();
          }
          this.damagePlayer(p.damage);
        }
        if (p.active) {
          enemyProjCount++;
        }
      }
    }
    this.activeEnemyProjectiles = enemyProjCount;
  }

  private spawnBurst(_x: number, _y: number, _z: number, _count: number, _color: number, _speed: number) {
    // 3D particles stripped for steady 60 FPS without GC or particle overdraw
  }

  private updateParticles(_dt: number) {
    // Particles disabled
  }

  private advanceSector() {
    if (this.sectorIdx + 1 < SECTORS.length) {
      audio.playExitOpen();
      this.beginSectorLoad(this.sectorIdx + 1, {
        isNewGame: false,
        fromGesture: false,
        healBonus: 30,
        startMusicAfter: true,
      });
    } else {
      this.exitPointerLock();
      audio.stopMusic();
      audio.playExitOpen();
      this.setPhase('victory');
    }
  }

  private render(timeSec: number, dt: number) {
    if (this.phase === 'loading') return;
    this.syncRenderResolution();
    const shakeMag = this.trauma * this.trauma;
    const shakeAngle = shakeMag * (Math.random() - 0.5) * 0.05;
    const shakePitch = (shakeMag * (Math.random() - 0.5) * 14 + this.landingDip) * 0.7;

    let bobX = this.phase === 'playing' && this.moveState.grounded ? Math.sin(this.walkDist * 2.6) * 3 : 0;
    let bobY = this.phase === 'playing' && this.moveState.grounded ? Math.abs(Math.cos(this.walkDist * 2.6)) * 2.5 : 0;

    // Identical crisp diagonal cleave swing motion for Hacha de Asalto & Espada de Plasma Roja (+80% faster sword swing)
    const swordChargeRatio = 0;

    let slashProgress = 0;
    if (!this.jojoMode && (this.weapon === 0 || this.weapon === 5) && this.weaponFireAnim > 0) {
      const swingDur =
        this.weapon === 5
          ? 0.20
          : this.debugMode
          ? 0.14
          : this.dlcMods.plasmaAxe && this.weapon === 0
          ? 0.16
          : 0.22;
      slashProgress = 1 - Math.min(1, this.weaponFireAnim / swingDur);
      bobX += Math.round(6 - slashProgress * 16);
      bobY += Math.round(Math.sin(slashProgress * Math.PI) * 7 - 1.5);
    }

    const dashFlash = this.moveState.dashTimer > 0 ? this.moveState.dashTimer / 0.40 : 0;

    this.raycaster.renderFrame(
      this.ctx,
      this.assets,
      this.sector.grid,
      this.sector.elevations,
      this.sector.ceilings,
      this.sector.width,
      this.sector.height,
      this.sector.floorTexId,
      this.sector.ceilingTint,
      this.moveState.x,
      this.moveState.y,
      this.moveState.z,
      this.pAngle + shakeAngle,
      shakePitch,
      this.exitUnlocked,
      this.muzzleFlash,
      this.hurtFlash,
      this.pickupFlash,
      dashFlash,
      this.enemies,
      this.items,
      this.projectiles,
      this.particles,
      this.weapon,
      bobX,
      bobY,
      this.weaponRecoilY * 0.7,
      this.weaponFireAnim > 0,
      this.phase === 'playing' || this.phase === 'booster',
      timeSec,
      slashProgress,
      this.debugMode,
      this.banners,
      this.aimLocked,
      0,
      this.dlcMode ? CLICHE_PENTAGRAMS : [],
      0,
      this.dlcMods.plasmaAxe,
      this.jojoMode,
      this.jojoLastHand,
      this.jojoReloadTimer > 0,
      this.jojoReloadTimer > 0 ? 1 - this.jojoReloadTimer / JOJO_RELOAD_SECONDS : 0,
      this.weaponFireAnim > 0 ? Math.min(1, this.weaponFireAnim / 0.14) : 0
    );

    if (this.phase === 'playing' && this.showAutomap && this.automapCtx && this.automapCanvas) {
      this.automapSyncTimer += dt;
      const moved =
        Math.abs(this.moveState.x - this.lastMapX) > 0.06 ||
        Math.abs(this.moveState.y - this.lastMapY) > 0.06 ||
        Math.abs(this.pAngle - this.lastMapAngle) > 0.05;
      const interval = moved ? 0.1 : 0.25;
      if (this.automapSyncTimer >= interval) {
        this.automapSyncTimer = 0;
        this.lastMapX = this.moveState.x;
        this.lastMapY = this.moveState.y;
        this.lastMapAngle = this.pAngle;
        this.renderAutomap(this.automapCtx, this.automapCanvas.width, this.automapCanvas.height);
      }
    }
  }

  private rebuildAutomapCache(scale: number) {
    if (typeof document === 'undefined') return;
    const mw = this.sector.width;
    const mh = this.sector.height;
    const cw = Math.ceil(mw * scale);
    const ch = Math.ceil(mh * scale);
    if (!this.automapCacheCanvas) {
      this.automapCacheCanvas = document.createElement('canvas');
    }
    this.automapCacheCanvas.width = cw;
    this.automapCacheCanvas.height = ch;
    const cctx = this.automapCacheCanvas.getContext('2d', { alpha: false });
    if (!cctx) return;

    const grid = this.sector.grid;
    const elev = this.sector.elevations;
    const ceil = this.sector.ceilings;
    const isHell = this.sector.floorTexId === 3;
    cctx.fillStyle = isHell ? '#170c0d' : '#090807';
    cctx.fillRect(0, 0, cw, ch);

    for (let ty = 0; ty < mh; ty++) {
      for (let tx = 0; tx < mw; tx++) {
        const idx = ty * mw + tx;
        const cell = grid[idx];
        const sx = tx * scale;
        const sy = ty * scale;

        if (cell === 9) {
          cctx.fillStyle = '#22c55e';
          cctx.fillRect(sx, sy, scale, scale);
        } else if (cell > 0) {
          cctx.fillStyle = isHell
            ? cell === 8
              ? '#5c1d18'
              : '#451a19'
            : cell === 1 || cell === 4
            ? '#334155'
            : '#475569';
          cctx.fillRect(sx, sy, scale - 1, scale - 1);
        } else {
          const hVal = elev[idx];
          if (ceil[idx] > 0) {
            cctx.fillStyle = '#102736';
            cctx.fillRect(sx, sy, scale, scale);
          } else if (hVal > 0.1) {
            cctx.fillStyle = isHell
              ? hVal > 1.2
                ? '#3f1816'
                : '#2b1414'
              : hVal > 1.2
              ? '#293542'
              : '#1b242e';
            cctx.fillRect(sx, sy, scale, scale);
          }
        }
      }
    }
    this.automapCacheDirty = false;
  }

  private renderAutomap(mctx: CanvasRenderingContext2D, w: number, h: number) {
    const scale = 8;
    const cx = w >> 1;
    const cy = h >> 1;
    const px = this.moveState.x;
    const py = this.moveState.y;

    if (this.automapCacheDirty || !this.automapCacheCanvas) {
      this.rebuildAutomapCache(scale);
    }

    mctx.fillStyle = this.sector.floorTexId === 3 ? '#170c0d' : '#090807';
    mctx.fillRect(0, 0, w, h);

    if (this.automapCacheCanvas) {
      const cache = this.automapCacheCanvas;
      const srcX = Math.round(px * scale - cx);
      const srcY = Math.round(py * scale - cy);
      const sx0 = Math.max(0, srcX);
      const sy0 = Math.max(0, srcY);
      const dx0 = sx0 - srcX;
      const dy0 = sy0 - srcY;
      const sw = Math.min(cache.width - sx0, w - dx0);
      const sh = Math.min(cache.height - sy0, h - dy0);
      if (sw > 0 && sh > 0) {
        mctx.drawImage(cache, sx0, sy0, sw, sh, dx0, dy0, sw, sh);
      }
    }

    // Pickups & Active Enemies strictly within MAX_RENDER_DIST (fast integer fillRect only, zero arc/path)
    const mapMaxSq = MAX_RENDER_DIST * MAX_RENDER_DIST;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active) continue;
      const dx = it.x - px;
      const dy = it.y - py;
      if (dx * dx + dy * dy > mapMaxSq) continue;
      const sx = (cx + dx * scale) | 0;
      const sy = (cy + dy * scale) | 0;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      mctx.fillStyle = it.kind === 'barrel' ? '#84cc16' : '#38bdf8';
      mctx.fillRect(sx - 1, sy - 1, 2, 2);
    }

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active || e.corpse || e.hp <= 0) continue;
      const dx = e.x - px;
      const dy = e.y - py;
      const isBoss =
        e.kind === 'cyberdemon' || e.kind === 'succubus' || e.kind === 'helllord' || e.kind === 'v2';
      if (!isBoss && dx * dx + dy * dy > mapMaxSq) continue;
      const sx = (cx + dx * scale) | 0;
      const sy = (cy + dy * scale) | 0;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      mctx.fillStyle =
        e.kind === 'v2'
          ? '#facc15'
          : e.kind === 'helllord'
          ? '#f97316'
          : e.kind === 'succubus'
          ? '#ec4899'
          : e.kind === 'baron'
          ? '#f59e0b'
          : '#ef4444';
      mctx.fillRect(sx - 1, sy - 1, 3, 3);
    }

    // Summoning pentagram beacons when Cliche Survivor DLC is active
    if (this.dlcMode) {
      mctx.fillStyle = '#f43f5e';
      for (let i = 0; i < CLICHE_PENTAGRAMS.length; i++) {
        const pg = CLICHE_PENTAGRAMS[i];
        const px0 = (cx + (pg.x - px) * scale) | 0;
        const py0 = (cy + (pg.y - py) * scale) | 0;
        if (px0 >= 2 && py0 >= 2 && px0 < w - 2 && py0 < h - 2) {
          mctx.fillRect(px0 - 2, py0 - 2, 5, 5);
        }
      }
    }

    // Summit Exit Beacon (crisp square marker)
    const ex = (cx + (this.sector.exitPos.x - px) * scale) | 0;
    const ey = (cy + (this.sector.exitPos.y - py) * scale) | 0;
    const clampedX = Math.max(4, Math.min(w - 5, ex));
    const clampedY = Math.max(4, Math.min(h - 5, ey));
    mctx.fillStyle = '#4ade80';
    mctx.fillRect(clampedX - 2, clampedY - 2, 4, 4);

    // Player body + facing nose tick (zero path allocations)
    mctx.fillStyle = '#fbbf24';
    mctx.fillRect(cx - 2, cy - 2, 4, 4);
    mctx.fillStyle = '#fef08a';
    const nx = (cx + Math.round(Math.cos(this.pAngle) * 4)) | 0;
    const ny = (cy + Math.round(Math.sin(this.pAngle) * 4)) | 0;
    mctx.fillRect(nx - 1, ny - 1, 2, 2);
  }

  private emitHud(force = true) {
    const bosses = extractBossHudList(this.enemies);
    const boss =
      bosses.length > 0
        ? bosses[0]
        : null;
    const hp = Math.round(this.hp);
    const armor = Math.round(this.armor);
    const dashCd = 1.1 * this.dlcMods.dashCooldownMult;
    const maxDash = this.debugMode ? 2 : this.dlcMods.dashMaxPct;
    const maxDashPct = Math.round(maxDash * 100);
    const dashCharge = Math.max(0, Math.min(maxDash, 1 - this.moveState.dashCooldown / dashCd));
    const dashPct = Math.round(dashCharge * 100);
    const elevation = Math.round(this.moveState.z * 10);
    const bossHp = boss ? boss.hp : 0;
    const bossShieldHp = boss ? boss.shieldHp : 0;
    const bossShieldTimer = boss ? boss.shieldTimer : 0;
    const bossSummaryKey =
      bosses.length > 0
        ? bosses.map((b) => `${b.id}:${b.hp}:${b.shieldHp}:${b.shieldTimer}`).join(',')
        : '';
    let dlcEnemiesLeft = 0;
    if (this.dlcMode) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.active && !e.corpse && e.hp > 0) dlcEnemiesLeft++;
      }
    }

    if (!force && this.phase === 'playing') {
      const reloadKey = Math.round(this.jojoReloadTimer * 10);
      const hudKey = `${hp}|${armor}|${this.superArmor ? 1 : 0}|${dashPct}|${maxDashPct}|${elevation}|${this.weapon}|${this.ammo.bullets}|${this.ammo.shells}|${this.ammo.cells}|${this.sectorIdx}|${this.faceMood}|${this.currentFps}|${this.mutedFlag()}|${this.showAutomap ? 1 : 0}|${this.bannerText}|${bossSummaryKey}|${this.lustyMode ? 1 : 0}|${this.v2EasterEgg ? 1 : 0}|${this.showCheatList ? 1 : 0}|${this.debugMode ? 1 : 0}|${this.aimLocked ? 1 : 0}|${this.pointerLocked ? 1 : 0}|${this.dlcMode ? 1 : 0}|${this.dlcRound}|${dlcEnemiesLeft}|${this.dlcMods.plasmaAxe ? 1 : 0}|${this.jojoMode ? 1 : 0}|${this.jojoShotsLeft}|${reloadKey}`;
      if (hudKey === this.lastHudKey) return;
      this.lastHudKey = hudKey;
    } else {
      this.lastHudKey = '';
    }

    this.onHudUpdate({
      phase: this.phase,
      hp,
      maxHp: this.maxHp,
      armor,
      maxArmor: this.maxArmor,
      superArmor: this.superArmor,
      dashCharge,
      maxDash,
      elevation,
      weapon: this.weapon,
      unlockedWeapons: [...this.unlockedWeapons] as [boolean, boolean, boolean, boolean, boolean, boolean],
      ammo: { ...this.ammo },
      sectorIndex: this.sectorIdx,
      sectorCount: SECTORS.length,
      sectorName: this.dlcMode
        ? isClicheHellRound(this.dlcRound)
          ? 'CLICHE SURVIVOR · INFIERNO'
          : 'CLICHE SURVIVOR · ARENA PENTAGRAMA'
        : this.sector.name,
      exitUnlocked: this.exitUnlocked,
      aimDeviationNorm: 0,
      aimLocked: this.aimLocked,
      faceMood: this.faceMood,
      hurtFlash: 0,
      fps: this.currentFps,
      muted: audio.isMuted(),
      musicOn: false,
      showAutomap: this.showAutomap,
      bannerText: this.bannerText,
      pointerLocked: this.pointerLocked,
      bossName: boss ? boss.name : '',
      bossHp,
      bossMaxHp: boss ? boss.maxHp : 0,
      bossShieldHp,
      bossShieldMaxHp: boss ? boss.shieldMaxHp : 0,
      bossShieldTimer,
      bosses,
      lustyMode: this.lustyMode,
      v2EasterEgg: this.v2EasterEgg,
      showCheatList: this.showCheatList,
      debugMode: this.debugMode,
      debugUnlocked: this.debugUnlocked,
      loadingProgress: this.loadingProgress,
      loadingStage: this.loadingStage,
      dlcMode: this.dlcMode,
      dlcRound: this.dlcRound,
      dlcEnemiesLeft,
      plasmaAxe: this.dlcMods.plasmaAxe,
      jojoMode: this.jojoMode,
      jojoShotsLeft: this.jojoShotsLeft,
      jojoReloadTimer: Number(this.jojoReloadTimer.toFixed(1)),
      boosterChoices: [...this.boosterChoices],
      activeBoosters: [...this.activeBoosters],
    });
  }

  private mutedFlag(): number {
    return audio.isMuted() ? 1 : 0;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!e.repeat && e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key)) {
      this.cheatBuffer = (this.cheatBuffer + e.key.toLowerCase()).slice(-16);
      if (this.phase === 'booster' && this.cheatBuffer.endsWith('all')) {
        e.preventDefault();
        this.cheatBuffer = '';
        this.pickAllBoosters();
        return;
      }
      const cheat = matchSecretCheatCode(this.cheatBuffer);
      if (cheat) {
        this.cheatBuffer = '';
        this.applySecretCheat(cheat);
        return;
      }
    }

    if (e.repeat) {
      if (!this.showCheatList) this.heldKeys.add(e.code);
      return;
    }

    if (e.code === 'Escape' && this.showCheatList) {
      e.preventDefault();
      this.closeCheatList();
      return;
    }

    if (this.showCheatList) {
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') {
        e.preventDefault();
        this.pauseGame();
        return;
      } else if (this.phase === 'paused') {
        e.preventDefault();
        this.resumeGame();
        return;
      }
    }

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (e.code === 'Tab' && this.phase === 'playing') {
      e.preventDefault();
      this.toggleAutomap();
      return;
    }

    if (this.phase === 'loading') {
      return;
    }

    if (this.phase === 'booster') {
      if (e.code === 'Digit1') {
        e.preventDefault();
        this.pickBooster(0);
      } else if (e.code === 'Digit2') {
        e.preventDefault();
        this.pickBooster(1);
      } else if (e.code === 'Digit3') {
        e.preventDefault();
        this.pickBooster(2);
      } else if (e.code === 'Digit4') {
        e.preventDefault();
        this.pickBooster(3);
      } else if (e.code === 'Digit5') {
        e.preventDefault();
        this.pickBooster(4);
      }
      return;
    }

    if (
      e.code === 'KeyR' &&
      (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'gameover' || this.phase === 'victory')
    ) {
      if (this.dlcMode) {
        this.startClicheDlc(true);
      } else {
        this.startNewGame(0);
      }
      return;
    }

    if ((e.code === 'Enter' || e.code === 'Space') && this.phase === 'title') {
      e.preventDefault();
      this.startNewGame(0);
      return;
    }

    if (e.code === 'Space' && this.phase === 'playing') {
      e.preventDefault();
    }

    this.heldKeys.add(e.code);
    this.justPressedKeys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (e.target instanceof HTMLElement && e.target.closest('button')) return;
    audio.unlock();
    this.mouseDown = true;
    this.mouseJustPressed = true;
    if (!this.pointerLocked) {
      this.requestCanvasLock();
    }
  };

  private onMouseUp = () => {
    this.mouseDown = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (performance.now() < this.pointerLockWarpIgnoreUntil) return;
    if (Math.abs(e.movementX) > 220) return;
    if (this.pointerLocked || this.mouseDown) {
      this.pendingMouseDeltaX += e.movementX;
    }
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.pendingMouseDeltaX = 0;
    if (this.pointerLocked) {
      this.pointerLockWarpIgnoreUntil = performance.now() + 90;
    }
    this.emitHud();
  };

  private onBlur = () => {
    this.clearInputs();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private unbindEvents() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }
}
