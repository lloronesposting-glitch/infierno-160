export const RENDER_W = 128;
export const RENDER_H = 128;
export const HALF_H = RENDER_H >> 1;
export const FOV = Math.PI / 2.6;
export const HALF_FOV = FOV * 0.5;

export type GamePhase = 'title' | 'loading' | 'playing' | 'booster' | 'paused' | 'victory' | 'gameover';

export type WeaponId = 0 | 1 | 2 | 3 | 4 | 5;

export type BoosterRarity = 'comun' | 'raro' | 'epico' | 'legendario' | 'mitico';

export interface BoosterOption {
  id: string;
  rarity: BoosterRarity;
  title: string;
  description: string;
  statTag: string;
  kind:
    | 'weapon_dmg'
    | 'axe_parry'
    | 'dash_iframes'
    | 'dash_speed'
    | 'dash_dist'
    | 'dash_cdr'
    | 'dash_combo'
    | 'dash_max'
    | 'ammo_pack';
  weaponId?: WeaponId;
  ammoGain?: { bullets?: number; shells?: number; cells?: number };
  value: number;
}

export interface DlcModifiers {
  weaponDamageMult: [number, number, number, number, number, number];
  baseAxeParry: boolean;
  plasmaAxe: boolean;
  dashSpeedMult: number;
  dashDurationMult: number;
  dashCooldownMult: number;
  dashMaxPct: number;
  dashIframes: boolean;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  key: string;
  cooldown: number;
  pellets: number;
  spreadRad: number;
  damage: number;
  ammoCost: number;
  ammoType: 'melee' | 'bullets' | 'shells' | 'cells';
  isMelee?: boolean;
  meleeRange?: number;
  isProjectile: boolean;
  projectileSpeed: number;
  knockback: number;
  hitstop: number;
  shake: number;
  muzzleColor: number;
  automatic: boolean;
}

export type EnemyKind = 'trooper' | 'imp' | 'pinky' | 'baron' | 'cyberdemon' | 'succubus' | 'helllord' | 'v2';

export type EnemyAiState = 'patrol' | 'chase' | 'windup' | 'recover' | 'ko';

export interface Enemy {
  id: number;
  active: boolean;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number; // ground elevation
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  state: EnemyAiState;
  stateTimer: number;
  hitFlashTimer: number;
  animPhase: number;
  strafeDir: number;
  attackCooldown: number;
  hasAttackToken: boolean;
  koTimer: number;
  corpse: boolean;
  steerX: number;
  steerY: number;
  cachedSight: boolean;
  shieldHp: number;
  shieldMaxHp: number;
  shieldTimer: number;
  shieldCooldown: number;
  shieldPhaseCount: number;
  attackPattern: number;
  dashTimer?: number;
  teleportCooldown?: number;
}

export type PickupKind =
  | 'medkit'
  | 'armor'
  | 'shells'
  | 'bullets'
  | 'cells'
  | 'chaingun'
  | 'plasma'
  | 'barrel';

export interface WorldItem {
  id: number;
  active: boolean;
  kind: PickupKind;
  x: number;
  y: number;
  z: number;
  hp: number;
  hitFlash: number;
  bobOffset: number;
}

export interface Projectile {
  active: boolean;
  fromPlayer: boolean;
  kind: 'fireball' | 'plasma' | 'baron_orb' | 'rocket' | 'heart_orb' | 'nail_ray';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  radius: number;
  life: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: number;
  size: number;
  life: number;
  maxLife: number;
}

export interface WorldBanner {
  x: number;
  y: number;
  z: number;
}

export interface SectorDef {
  id: number;
  name: string;
  subtitle: string;
  ceilingTint: number;
  floorTexId: number;
  width: number;
  height: number;
  grid: number[];       // 0 = walkable, >0 = solid cliff/wall
  elevations: number[]; // floor height in tiles (0.0 valley .. 2.8 summit lab)
  ceilings: number[];   // 0 = open sky, >0 = lab ceiling height
  playerStart: { x: number; y: number; angle: number };
  exitPos: { x: number; y: number };
  exitRequiresBoss?: boolean;
  enemies: Array<{ kind: EnemyKind; x: number; y: number }>;
  items: Array<{ kind: PickupKind; x: number; y: number }>;
  banners?: Array<{ x: number; y: number }>;
  pentagrams?: Array<{ x: number; y: number }>;
}

export interface AimTargetResult {
  enemyId: number;
  targetAngle: number;
  angleDiff: number;
  screenNormX: number;
  distance: number;
}

export interface BossHudInfo {
  id: number;
  kind: EnemyKind;
  name: string;
  hp: number;
  maxHp: number;
  shieldHp: number;
  shieldMaxHp: number;
  shieldTimer: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  dashCharge: number; // 0..1 normal, 0..2 in Debug Mode
  maxDash: number;    // 1 normal, 2 in Debug Mode
  elevation: number;
  weapon: WeaponId;
  unlockedWeapons: [boolean, boolean, boolean, boolean, boolean, boolean];
  ammo: {
    bullets: number;
    shells: number;
    cells: number;
  };
  sectorIndex: number;
  sectorCount: number;
  sectorName: string;
  exitUnlocked: boolean;
  aimDeviationNorm: number;
  aimLocked: boolean;
  faceMood: 'normal' | 'grin' | 'pain' | 'rage' | 'dead';
  hurtFlash: number;
  fps: number;
  muted: boolean;
  musicOn: boolean;
  showAutomap: boolean;
  bannerText: string;
  pointerLocked: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossShieldHp: number;
  bossShieldMaxHp: number;
  bossShieldTimer: number;
  bosses: BossHudInfo[];
  lustyMode: boolean;
  v2EasterEgg: boolean;
  showCheatList: boolean;
  debugMode: boolean;
  debugUnlocked: boolean;
  loadingProgress: number;
  loadingStage: string;
  dlcMode: boolean;
  dlcRound: number;
  dlcEnemiesLeft: number;
  plasmaAxe: boolean;
  superArmor: boolean;
  jojoMode: boolean;
  jojoShotsLeft: number;
  jojoReloadTimer: number;
  boosterChoices: BoosterOption[];
  activeBoosters: string[];
}
