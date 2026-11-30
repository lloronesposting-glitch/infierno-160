import { WEAPON_SPECS } from './aimAssist';
import { BoosterOption, BoosterRarity, BossHudInfo, DlcModifiers, Enemy, EnemyKind, WeaponId } from './types';

export const CLICHE_PENTAGRAMS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 17.0, y: 22.5 },
  { x: 9.0, y: 21.0 },
  { x: 25.0, y: 21.0 },
  { x: 10.5, y: 11.0 },
  { x: 23.5, y: 11.0 },
];

export const DASH_IFRAME_DURATION = 0.16;
export const DASH_IFRAME_GUARD_COOLDOWN = 0.65;
export const CYBERDEMON_MAX_HP = 2600;
export const SUCCUBUS_MAX_HP = 3800;
export const HELLLORD_MAX_HP = 4200;

export function getBossDisplayName(kind: EnemyKind): string {
  if (kind === 'helllord') return 'SEÑOR DEL INFIERNO · JEFE FINAL';
  if (kind === 'succubus') return 'SÚCUBO REINA · SEÑORA DEL ABISMO';
  return 'CYBERDEMON · TITÁN DEL ABISMO';
}

export function extractBossHudList(enemies: ReadonlyArray<Enemy>): BossHudInfo[] {
  const list: BossHudInfo[] = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.active || e.corpse || e.hp <= 0) continue;
    if (e.kind !== 'cyberdemon' && e.kind !== 'succubus' && e.kind !== 'helllord') continue;
    list.push({
      id: e.id,
      kind: e.kind,
      name: getBossDisplayName(e.kind),
      hp: Math.round(e.hp),
      maxHp: e.maxHp,
      shieldHp: Math.round(e.shieldHp),
      shieldMaxHp: e.shieldMaxHp,
      shieldTimer: Math.round(e.shieldTimer * 10) / 10,
    });
  }
  return list;
}

export function getClicheBossDamageMultiplier(dlcMode: boolean, round: number): number {
  if (dlcMode && round > 0 && round % 15 === 0 && round % 20 !== 0) {
    return 0.4; // Round 15 Cyberdemon + Succubus deal 60% less damage
  }
  return 1;
}

export function getClicheBossCooldownMultiplier(dlcMode: boolean, round: number): number {
  if (dlcMode && round > 0 && round % 15 === 0 && round % 20 !== 0) {
    return 1.9; // Round 15 bosses fire much less frequently to keep frame pacing smooth
  }
  return 1;
}

export const RARITY_META: Record<
  BoosterRarity,
  {
    label: string;
    dmgBonusPct: number;
    weight: number;
    borderClass: string;
    badgeClass: string;
    textClass: string;
  }
> = {
  comun: {
    label: 'COMÚN',
    dmgBonusPct: 4,
    weight: 40,
    borderClass: 'border-[#6b7280]',
    badgeClass: 'bg-[#1f2937] text-[#e5e7eb]',
    textClass: 'text-[#d1d5db]',
  },
  raro: {
    label: 'RARO',
    dmgBonusPct: 7,
    weight: 28,
    borderClass: 'border-[#38bdf8]',
    badgeClass: 'bg-[#0c2d48] text-[#7dd3fc]',
    textClass: 'text-[#38bdf8]',
  },
  epico: {
    label: 'ÉPICO',
    dmgBonusPct: 11,
    weight: 18,
    borderClass: 'border-[#a855f7]',
    badgeClass: 'bg-[#2e1065] text-[#e9d5ff]',
    textClass: 'text-[#c084fc]',
  },
  legendario: {
    label: 'LEGENDARIO',
    dmgBonusPct: 16,
    weight: 10,
    borderClass: 'border-[#f59e0b]',
    badgeClass: 'bg-[#451a03] text-[#fde68a]',
    textClass: 'text-[#fbbf24]',
  },
  mitico: {
    label: 'MÍTICO',
    dmgBonusPct: 22,
    weight: 4,
    borderClass: 'border-[#ef4444]',
    badgeClass: 'bg-[#450a0a] text-[#fecaca]',
    textClass: 'text-[#f87171]',
  },
};

const RARITY_ORDER: ReadonlyArray<BoosterRarity> = ['comun', 'raro', 'epico', 'legendario', 'mitico'];

export function createDefaultDlcModifiers(): DlcModifiers {
  return {
    weaponDamageMult: [1, 1, 1, 1, 1, 1],
    baseAxeParry: false,
    plasmaAxe: false,
    dashSpeedMult: 1,
    dashDurationMult: 1,
    dashCooldownMult: 1,
    dashMaxPct: 1,
    dashIframes: false,
  };
}

export function isClicheBoosterRound(round: number): boolean {
  return round > 0;
}

export function isClicheBossRound(round: number): boolean {
  return round > 0 && round % 5 === 0;
}

export function isClicheHellRound(round: number): boolean {
  return round === 20;
}

export function getClicheBoosterChoiceCount(round: number): number {
  return isClicheBossRound(round) ? 5 : 3;
}

export function shouldUnlockPlasmaAxeOnRoundClear(round: number, dlcMode: boolean): boolean {
  return Boolean(dlcMode && round === 10);
}

export function addUncappedAmmo(
  current: { bullets: number; shells: number; cells: number },
  gain: { bullets?: number; shells?: number; cells?: number }
): { bullets: number; shells: number; cells: number } {
  return {
    bullets: Math.max(0, current.bullets + (gain.bullets ?? 0)),
    shells: Math.max(0, current.shells + (gain.shells ?? 0)),
    cells: Math.max(0, current.cells + (gain.cells ?? 0)),
  };
}

export function collectBoosterAmmoGain(
  options: ReadonlyArray<BoosterOption>
): { bullets: number; shells: number; cells: number } {
  let bullets = 0;
  let shells = 0;
  let cells = 0;
  for (let i = 0; i < options.length; i++) {
    const gain = options[i].ammoGain;
    if (!gain) continue;
    bullets += gain.bullets ?? 0;
    shells += gain.shells ?? 0;
    cells += gain.cells ?? 0;
  }
  return { bullets, shells, cells };
}

export function shouldUnlockDebugOnBossKill(
  isBoss: boolean,
  exitRequiresBoss: boolean | undefined,
  exitUnlocked: boolean,
  dlcMode: boolean
): boolean {
  return Boolean(isBoss && !dlcMode && exitRequiresBoss && !exitUnlocked);
}

export function rollBoosterRarity(rng: () => number = Math.random, round = 1): BoosterRarity {
  const tierShift = Math.min(8, Math.floor(Math.max(0, round - 1) / 3));
  const weights: Record<BoosterRarity, number> = {
    comun: Math.max(24, RARITY_META.comun.weight - tierShift * 2),
    raro: RARITY_META.raro.weight,
    epico: RARITY_META.epico.weight + Math.floor(tierShift * 0.75),
    legendario: RARITY_META.legendario.weight + Math.floor(tierShift * 0.6),
    // Keep Mítico ultra-rare (~4% base, max ~6%) so i-frames stay balanced and exciting
    mitico: Math.min(6, RARITY_META.mitico.weight + (round >= 10 ? 1 : 0)),
  };

  let total = 0;
  for (const r of RARITY_ORDER) total += weights[r];
  let roll = rng() * total;
  for (const r of RARITY_ORDER) {
    roll -= weights[r];
    if (roll <= 0) return r;
  }
  return 'comun';
}

function makeWeaponDamageOption(weaponId: WeaponId, rarity: BoosterRarity): BoosterOption {
  const spec = WEAPON_SPECS[weaponId];
  const pct = RARITY_META[rarity].dmgBonusPct;
  return {
    id: `dmg_${weaponId}_${rarity}`,
    rarity,
    title: `${spec.shortName} +${pct}% DAÑO`,
    description: `Aumenta el daño base de ${spec.name} un ${pct}% en toda la arena.`,
    statTag: `+${pct}% DAÑO`,
    kind: 'weapon_dmg',
    weaponId,
    value: pct / 100,
  };
}

const DASH_MAX_PCT_BY_RARITY: Record<BoosterRarity, number> = {
  comun: 10,
  raro: 15,
  epico: 25,
  legendario: 35,
  mitico: 50,
};

function makeDashMaxOption(rarity: BoosterRarity, mods: DlcModifiers): BoosterOption | null {
  const remPct = Math.round((2.0 - mods.dashMaxPct) * 100);
  if (remPct <= 0) return null;
  const gainPct = Math.min(DASH_MAX_PCT_BY_RARITY[rarity], remPct);
  return {
    id: `dash_max_${rarity}_${gainPct}`,
    rarity,
    title: `RESERVA DASH +${gainPct}%`,
    description: `Amplía la barra máxima de dash un +${gainPct}% (límite 200%).`,
    statTag: `+${gainPct}% DASH MÁX.`,
    kind: 'dash_max',
    value: gainPct / 100,
  };
}

function buildUtilityPoolForRarity(
  rarity: BoosterRarity,
  mods: DlcModifiers
): BoosterOption[] {
  const pool: BoosterOption[] = [];
  const dashMaxOpt = makeDashMaxOption(rarity, mods);
  if (dashMaxOpt) {
    pool.push(dashMaxOpt);
  }

  if (rarity === 'comun') {
    pool.push(
      {
        id: 'dash_speed_3',
        rarity: 'comun',
        title: 'IMPULSO +3% VELOCIDAD',
        description: 'Aumenta un 3% la velocidad punta del dash.',
        statTag: '+3% VEL. DASH',
        kind: 'dash_speed',
        value: 0.03,
      },
      {
        id: 'dash_dist_3',
        rarity: 'comun',
        title: 'ZANCADA +3% DISTANCIA',
        description: 'Extiende un 3% el alcance total de cada dash.',
        statTag: '+3% DIST. DASH',
        kind: 'dash_dist',
        value: 0.03,
      },
      {
        id: 'dash_cdr_5',
        rarity: 'comun',
        title: 'REFRIGERACIÓN -5%',
        description: 'Reduce un 5% la recarga del dash entre desplazamientos.',
        statTag: '-5% RECARGA DASH',
        kind: 'dash_cdr',
        value: 0.05,
      },
      {
        id: 'ammo_bullets_30',
        rarity: 'comun',
        title: 'CAJA DE BALAS +30',
        description: 'Añade +30 balas sin tope para Pistola y Chaingun.',
        statTag: '+30 BALAS',
        kind: 'ammo_pack',
        ammoGain: { bullets: 30 },
        value: 30,
      },
      {
        id: 'ammo_shells_10',
        rarity: 'comun',
        title: 'CARTUCHOS +10',
        description: 'Añade +10 cartuchos sin tope para la Escopeta.',
        statTag: '+10 CARTUCHOS',
        kind: 'ammo_pack',
        ammoGain: { shells: 10 },
        value: 10,
      }
    );
  } else if (rarity === 'raro') {
    pool.push(
      {
        id: 'dash_cdr_8',
        rarity: 'raro',
        title: 'PROPULSOR -8% RECARGA',
        description: 'Reduce un 8% el enfriamiento del dash para esquivas frecuentes.',
        statTag: '-8% RECARGA DASH',
        kind: 'dash_cdr',
        value: 0.08,
      },
      {
        id: 'dash_speed_5',
        rarity: 'raro',
        title: 'IMPULSO +5% VELOCIDAD',
        description: 'Aumenta un 5% la velocidad instantánea del dash.',
        statTag: '+5% VEL. DASH',
        kind: 'dash_speed',
        value: 0.05,
      },
      {
        id: 'dash_dist_5',
        rarity: 'raro',
        title: 'ZANCADA +5% DISTANCIA',
        description: 'Extiende un 5% la distancia total de cada dash.',
        statTag: '+5% DIST. DASH',
        kind: 'dash_dist',
        value: 0.05,
      },
      {
        id: 'ammo_cells_28',
        rarity: 'raro',
        title: 'CÉLULAS PLASMA +28',
        description: 'Añade +28 células energéticas sin tope para el Cañón de Plasma.',
        statTag: '+28 PLASMA',
        kind: 'ammo_pack',
        ammoGain: { cells: 28 },
        value: 28,
      },
      {
        id: 'ammo_duo_raro',
        rarity: 'raro',
        title: 'SUMINISTRO BALÍSTICO',
        description: 'Añade +45 balas y +14 cartuchos sin límite máximo.',
        statTag: '+45 BALAS · +14 CART.',
        kind: 'ammo_pack',
        ammoGain: { bullets: 45, shells: 14 },
        value: 59,
      }
    );
  } else if (rarity === 'epico') {
    if (!mods.baseAxeParry && !mods.plasmaAxe) {
      pool.push({
        id: 'axe_parry',
        rarity: 'epico',
        title: 'HACHA BASE PARRY',
        description: 'El hacha base ahora puede parriar y devolver proyectiles enemigos.',
        statTag: 'PARRY DE PROYECTILES',
        kind: 'axe_parry',
        value: 1,
      });
    }
    pool.push(
      {
        id: 'dash_dist_7',
        rarity: 'epico',
        title: 'ZANCADA +7% DISTANCIA',
        description: 'Extiende un 7% la distancia recorrida al dashear.',
        statTag: '+7% DIST. DASH',
        kind: 'dash_dist',
        value: 0.07,
      },
      {
        id: 'dash_speed_7',
        rarity: 'epico',
        title: 'TURBO +7% VELOCIDAD',
        description: 'Aumenta un 7% la aceleración inicial del dash.',
        statTag: '+7% VEL. DASH',
        kind: 'dash_speed',
        value: 0.07,
      },
      {
        id: 'ammo_heavy_epico',
        rarity: 'epico',
        title: 'CARGAMENTO INFERNAL',
        description: 'Añade +70 balas, +20 cartuchos y +35 células de plasma.',
        statTag: '+70/+20/+35 MUN.',
        kind: 'ammo_pack',
        ammoGain: { bullets: 70, shells: 20, cells: 35 },
        value: 125,
      }
    );
  } else if (rarity === 'legendario') {
    if (!mods.baseAxeParry && !mods.plasmaAxe) {
      pool.push({
        id: 'axe_parry_leg',
        rarity: 'legendario',
        title: 'HACHA BASE PARRY',
        description: 'El hacha base ahora puede parriar y devolver proyectiles enemigos.',
        statTag: 'PARRY DE PROYECTILES',
        kind: 'axe_parry',
        value: 1,
      });
    }
    pool.push(
      {
        id: 'dash_combo_leg',
        rarity: 'legendario',
        title: 'TURBINAS DE ÉLITE',
        description: 'Acelera el dash (+8% velocidad, +6% distancia, -8% recarga).',
        statTag: '+8% VEL · -8% CD',
        kind: 'dash_combo',
        value: 0.08,
      },
      {
        id: 'ammo_war_leg',
        rarity: 'legendario',
        title: 'ARSENAL DE GUERRA',
        description: 'Suministro masivo sin tope: +120 balas, +36 cartuchos y +65 células.',
        statTag: '+120/+36/+65 MUN.',
        kind: 'ammo_pack',
        ammoGain: { bullets: 120, shells: 36, cells: 65 },
        value: 221,
      }
    );
  } else if (rarity === 'mitico') {
    if (!mods.dashIframes) {
      pool.push({
        id: 'dash_iframes',
        rarity: 'mitico',
        title: 'ESQUIVA FANTASMA',
        description: 'Concede 0.16s de invencibilidad al iniciar el dash (guardia interna 0.65s).',
        statTag: '0.16s I-FRAMES',
        kind: 'dash_iframes',
        value: DASH_IFRAME_DURATION,
      });
    }
    pool.push({
      id: 'ammo_mythic',
      rarity: 'mitico',
      title: 'RESERVA DEL ABISMO',
      description: 'Recarga colosal sin tope: +200 balas, +60 cartuchos y +110 células.',
      statTag: '+200/+60/+110 MUN.',
      kind: 'ammo_pack',
      ammoGain: { bullets: 200, shells: 60, cells: 110 },
      value: 370,
    });
  }

  return pool;
}

export function generateBoosterChoices(
  mods: DlcModifiers,
  unlockedWeapons: ReadonlyArray<boolean>,
  round = 5,
  rng: () => number = Math.random
): BoosterOption[] {
  const availableWeapons: WeaponId[] = [];
  // Arena mode only uses the 5 core weapons (0..4); never generate upgrades for secret weapon 5 (Red Plasma Sword)
  for (let i = 0; i < 5; i++) {
    if (unlockedWeapons[i]) {
      availableWeapons.push(i as WeaponId);
    }
  }
  if (availableWeapons.length === 0) {
    availableWeapons.push(0, 1, 2);
  }

  const targetCount = getClicheBoosterChoiceCount(round);
  const chosen: BoosterOption[] = [];
  const usedKeys = new Set<string>();

  for (let slot = 0; slot < targetCount; slot++) {
    let candidate: BoosterOption | null = null;
    for (let attempt = 0; attempt < 24 && candidate === null; attempt++) {
      const rarity = rollBoosterRarity(rng, round);
      const utilPool = buildUtilityPoolForRarity(rarity, mods);
      const pickUtility = utilPool.length > 0 && (rarity === 'mitico' ? rng() < 0.78 : rng() < 0.52);

      let opt: BoosterOption;
      if (pickUtility) {
        opt = utilPool[Math.floor(rng() * utilPool.length) % utilPool.length];
      } else {
        const wid = availableWeapons[Math.floor(rng() * availableWeapons.length) % availableWeapons.length];
        opt = makeWeaponDamageOption(wid, rarity);
      }

      const uniqueKey = opt.kind === 'weapon_dmg' ? `w_${opt.weaponId}` : opt.kind === 'ammo_pack' ? 'ammo_pack' : opt.kind;
      if (!usedKeys.has(uniqueKey)) {
        usedKeys.add(uniqueKey);
        candidate = opt;
      }
    }

    if (!candidate) {
      for (let wIdx = 0; wIdx < availableWeapons.length; wIdx++) {
        const wid = availableWeapons[(slot + wIdx) % availableWeapons.length];
        if (!usedKeys.has(`w_${wid}`)) {
          usedKeys.add(`w_${wid}`);
          candidate = makeWeaponDamageOption(wid, rollBoosterRarity(rng, round));
          break;
        }
      }
    }

    if (!candidate) {
      const fallbackWid = availableWeapons[slot % availableWeapons.length];
      candidate = makeWeaponDamageOption(fallbackWid, rollBoosterRarity(rng, round));
    }
    chosen.push(candidate);
  }

  return chosen;
}

export function applyBoosterToModifiers(mods: DlcModifiers, option: BoosterOption): DlcModifiers {
  const next: DlcModifiers = {
    weaponDamageMult: [...mods.weaponDamageMult] as DlcModifiers['weaponDamageMult'],
    baseAxeParry: mods.baseAxeParry,
    plasmaAxe: mods.plasmaAxe,
    dashSpeedMult: mods.dashSpeedMult,
    dashDurationMult: mods.dashDurationMult,
    dashCooldownMult: mods.dashCooldownMult,
    dashMaxPct: mods.dashMaxPct,
    dashIframes: mods.dashIframes,
  };

  switch (option.kind) {
    case 'weapon_dmg':
      if (option.weaponId !== undefined) {
        next.weaponDamageMult[option.weaponId] = Number(
          (next.weaponDamageMult[option.weaponId] + option.value).toFixed(4)
        );
      }
      break;
    case 'axe_parry':
      next.baseAxeParry = true;
      break;
    case 'dash_iframes':
      next.dashIframes = true;
      break;
    case 'dash_speed':
      next.dashSpeedMult = Number((next.dashSpeedMult + option.value).toFixed(4));
      break;
    case 'dash_dist':
      next.dashDurationMult = Number((next.dashDurationMult + option.value).toFixed(4));
      break;
    case 'dash_cdr':
      next.dashCooldownMult = Math.max(0.62, Number((next.dashCooldownMult * (1 - option.value)).toFixed(4)));
      break;
    case 'dash_combo':
      next.dashSpeedMult = Number((next.dashSpeedMult + 0.08).toFixed(4));
      next.dashDurationMult = Number((next.dashDurationMult + 0.06).toFixed(4));
      next.dashCooldownMult = Math.max(0.62, Number((next.dashCooldownMult * 0.92).toFixed(4)));
      break;
    case 'dash_max':
      next.dashMaxPct = Math.min(2.0, Number((next.dashMaxPct + option.value).toFixed(4)));
      break;
    case 'ammo_pack':
      // Live ammo is granted directly via addUncappedAmmo in DoomGameEngine
      break;
  }

  return next;
}

export function applyAllBoostersToModifiers(
  mods: DlcModifiers,
  options: ReadonlyArray<BoosterOption>
): DlcModifiers {
  let acc = mods;
  for (let i = 0; i < options.length; i++) {
    acc = applyBoosterToModifiers(acc, options[i]);
  }
  return acc;
}

export function buildClicheWave(
  round: number,
  pentagrams: ReadonlyArray<{ x: number; y: number }> = CLICHE_PENTAGRAMS
): {
  spawns: Array<{ kind: EnemyKind; x: number; y: number }>;
  banner: string;
  isBossRound: boolean;
} {
  const safePentagrams = pentagrams.length > 0 ? pentagrams : CLICHE_PENTAGRAMS;
  const bossRound = isClicheBossRound(round);
  const spawns: Array<{ kind: EnemyKind; x: number; y: number }> = [];

  if (bossRound) {
    const northWest = safePentagrams[3] ?? safePentagrams[0];
    const northEast = safePentagrams[4] ?? safePentagrams[safePentagrams.length - 1];
    let banner = `CLICHE SURVIVOR · RONDA ${round} · OLEADA DE JEFE`;

    if (round === 5) {
      spawns.push({ kind: 'cyberdemon', x: 17.0, y: 11.0 });
      banner = 'RONDA 5 · JEFE: CYBERDEMON DEL INFIERNO';
    } else if (round === 10) {
      spawns.push({ kind: 'succubus', x: 17.0, y: 11.0 });
      banner = 'RONDA 10 · JEFE: SÚCUBO REINA (LUSTY)';
    } else if (round === 15) {
      spawns.push({ kind: 'cyberdemon', x: northWest.x, y: northWest.y });
      spawns.push({ kind: 'succubus', x: northEast.x, y: northEast.y });
      banner = 'RONDA 15 · ¡DOBLE JEFE: CYBERDEMON & SÚCUBO!';
    } else if (round === 20) {
      spawns.push({ kind: 'helllord', x: 17.0, y: 10.5 });
      banner = 'RONDA 20 · JEFE FINAL: SEÑOR DEL INFIERNO';
    } else if (round % 20 === 0) {
      spawns.push({ kind: 'helllord', x: 17.0, y: 10.5 });
      spawns.push({ kind: 'succubus', x: northEast.x, y: northEast.y });
      banner = `RONDA ${round} · APOCALIPSIS FINAL INFERNAL`;
    } else if (round % 15 === 0) {
      spawns.push({ kind: 'cyberdemon', x: northWest.x, y: northWest.y });
      spawns.push({ kind: 'succubus', x: northEast.x, y: northEast.y });
      banner = `RONDA ${round} · ¡DOBLE JEFE: CYBERDEMON & SÚCUBO!`;
    } else if (round % 10 === 0) {
      spawns.push({ kind: 'succubus', x: 17.0, y: 11.0 });
      banner = `RONDA ${round} · JEFE: SÚCUBO REINA`;
    } else {
      spawns.push({ kind: 'cyberdemon', x: 17.0, y: 11.0 });
      banner = `RONDA ${round} · JEFE: CYBERDEMON`;
    }

    // Boss rounds (5, 10, 15, 20...) spawn ONLY the boss encounter with zero normal escorts
    return {
      spawns,
      banner,
      isBossRound: true,
    };
  }

  const count = Math.min(10, 4 + Math.floor(round * 0.8));
  const pool: EnemyKind[] =
    round <= 2
      ? ['trooper', 'imp', 'trooper', 'pinky']
      : round <= 4
      ? ['imp', 'pinky', 'trooper', 'baron']
      : ['imp', 'pinky', 'baron', 'trooper'];

  for (let i = 0; i < count; i++) {
    const pt = safePentagrams[(i + round) % safePentagrams.length];
    const ring = Math.floor(i / safePentagrams.length);
    const angle = i * 2.39996 + round * 0.7;
    const offsetR = ring === 0 ? 0 : 1.05;
    spawns.push({
      kind: pool[(i + round) % pool.length],
      x: pt.x + Math.cos(angle) * offsetR,
      y: pt.y + Math.sin(angle) * offsetR,
    });
  }

  return {
    spawns,
    banner: `CLICHE SURVIVOR · RONDA ${round} · PENTAGRAMAS INFERNALES`,
    isBossRound: false,
  };
}
