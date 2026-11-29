import { EnemyKind, PickupKind, SectorDef } from './types';

interface MutableSectorGrid {
  width: number;
  height: number;
  grid: number[];
  elevations: number[];
  ceilings: number[];
}

function createMapCanvas(width: number, height: number, outerWall = 3): MutableSectorGrid {
  const grid = new Array<number>(width * height).fill(outerWall);
  const elevations = new Array<number>(width * height).fill(0);
  const ceilings = new Array<number>(width * height).fill(0);
  return { width, height, grid, elevations, ceilings };
}

function setWallRect(
  m: MutableSectorGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  wallTile: number
) {
  for (let y = Math.max(0, y0); y <= Math.min(m.height - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(m.width - 1, x1); x++) {
      m.grid[y * m.width + x] = wallTile;
    }
  }
}

function carveRoom(
  m: MutableSectorGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  elevLevel: number,
  roofed = false
) {
  const elev = elevLevel * 0.3;
  for (let y = Math.max(1, y0); y <= Math.min(m.height - 2, y1); y++) {
    for (let x = Math.max(1, x0); x <= Math.min(m.width - 2, x1); x++) {
      const idx = y * m.width + x;
      m.grid[idx] = 0;
      m.elevations[idx] = elev;
      m.ceilings[idx] = roofed ? elev + 1.65 : 0;
    }
  }
}

function setElevRect(
  m: MutableSectorGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  elevLevel: number,
  roofed?: boolean
) {
  const elev = elevLevel * 0.3;
  for (let y = Math.max(0, y0); y <= Math.min(m.height - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(m.width - 1, x1); x++) {
      const idx = y * m.width + x;
      m.elevations[idx] = elev;
      if (roofed !== undefined) {
        m.ceilings[idx] = roofed ? elev + 1.65 : 0;
      } else if (m.ceilings[idx] > 0) {
        m.ceilings[idx] = elev + 1.65;
      }
    }
  }
}

function finalizeSector(
  id: number,
  name: string,
  subtitle: string,
  ceilingTint: number,
  floorTexId: number,
  m: MutableSectorGrid,
  playerStart: { x: number; y: number; angle: number },
  exitPos: { x: number; y: number },
  enemies: Array<{ kind: EnemyKind; x: number; y: number }>,
  items: Array<{ kind: PickupKind; x: number; y: number }>,
  banners: Array<{ x: number; y: number }>,
  exitRequiresBoss = false
): SectorDef {
  return {
    id,
    name,
    subtitle,
    ceilingTint,
    floorTexId,
    width: m.width,
    height: m.height,
    grid: m.grid,
    elevations: m.elevations,
    ceilings: m.ceilings,
    playerStart,
    exitPos,
    enemies,
    items,
    banners,
    exitRequiresBoss,
  };
}

// ============================================================================
// SECTOR 1 (36x36): HANGAR ALPINO · BASE EXTERIOR (Optimized canyon opening)
// ============================================================================
function buildSector1(): SectorDef {
  const m = createMapCanvas(36, 36, 3);

  // Compact Alpine canyon start pass (short east corridor -> turns North quickly to keep spawn rays short & fast)
  carveRoom(m, 2, 29, 13, 33, 0, false);
  carveRoom(m, 10, 25, 16, 33, 0, false);
  setElevRect(m, 10, 27, 16, 28, 1); // smooth 0 -> 1 ramp
  carveRoom(m, 10, 23, 16, 26, 1, false);

  // Grand Open Courtyard with red demonic banners & central tech island
  carveRoom(m, 8, 13, 27, 23, 1, false);
  setWallRect(m, 16, 17, 19, 19, 1); // Central techbase bunker island
  setWallRect(m, 17, 17, 18, 17, 6); // Red demonic banner facing north
  setWallRect(m, 17, 19, 18, 19, 6); // Red demonic banner facing south

  // West Armory Tech Wing (roofed UAC hangar)
  carveRoom(m, 2, 11, 7, 23, 1, true);
  carveRoom(m, 7, 16, 9, 20, 1, true); // wide archway into courtyard
  setWallRect(m, 2, 11, 2, 23, 1);
  setWallRect(m, 2, 15, 2, 15, 6);
  setWallRect(m, 2, 19, 2, 19, 6);

  // East Elevated Ridge Catwalk
  carveRoom(m, 28, 11, 33, 25, 2, false);
  carveRoom(m, 26, 17, 28, 21, 2, false);
  setElevRect(m, 26, 17, 27, 21, 2); // 1 -> 2 step

  // North Summit Command Deck & Reactor Exit Hall (roofed, elev 3)
  carveRoom(m, 4, 2, 31, 10, 3, true);
  // Connecting switchback ramps (2 -> 3) on West & East
  carveRoom(m, 3, 9, 7, 12, 2, true);
  setElevRect(m, 3, 9, 7, 10, 3, true);
  carveRoom(m, 28, 9, 32, 12, 2, false);
  setElevRect(m, 28, 9, 32, 10, 3, true);
  // Central staircase into Command Deck
  carveRoom(m, 14, 10, 21, 13, 2, false);
  setElevRect(m, 14, 10, 21, 11, 3, true);

  // Techbase server pillars & red banner accents inside North Command Deck
  setWallRect(m, 1, 1, 34, 1, 1);
  setWallRect(m, 11, 4, 12, 6, 4);
  setWallRect(m, 22, 4, 23, 6, 4);
  setWallRect(m, 17, 1, 17, 1, 6);
  setWallRect(m, 25, 1, 25, 1, 6);
  // Exit Switch on North-East bulkhead
  m.grid[1 * m.width + 30] = 9;
  setElevRect(m, 28, 1, 32, 5, 3, true);

  return finalizeSector(
    1,
    'HANGAR ALPINO · BASE EXTERIOR',
    'Avanza por el cañón nevado hacia el patio principal y la cubierta norte',
    0xff987b62,
    2,
    m,
    { x: 4.5, y: 31.0, angle: 0 },
    { x: 30.5, y: 2.5 },
    [
      // Streamlined Sector 1 encounter count (>10 tiles past bend, zero spawn LOS/lag)
      { kind: 'trooper', x: 12.5, y: 20.0 },
      { kind: 'imp', x: 23.5, y: 20.5 },
      { kind: 'pinky', x: 11.5, y: 15.0 },
      { kind: 'imp', x: 21.5, y: 6.5 },
      { kind: 'baron', x: 28.5, y: 4.0 },
    ],
    [
      { kind: 'shells', x: 9.5, y: 31.0 },
      { kind: 'armor', x: 13.0, y: 27.5 },
      { kind: 'barrel', x: 14.5, y: 20.0 },
      { kind: 'medkit', x: 18.0, y: 15.5 },
      { kind: 'chaingun', x: 4.5, y: 21.0 },
      { kind: 'shells', x: 4.5, y: 15.5 },
      { kind: 'armor', x: 30.5, y: 23.5 },
      { kind: 'plasma', x: 7.5, y: 4.5 },
      { kind: 'medkit', x: 25.5, y: 4.5 },
    ],
    [
      { x: 10.5, y: 14.2 },
      { x: 25.5, y: 14.2 },
      { x: 14.5, y: 9.5 },
      { x: 21.5, y: 9.5 },
      { x: 28.2, y: 2.5 },
      { x: 17.5, y: 15.5 },
    ]
  );
}

// ============================================================================
// SECTOR 2 (38x38): PLANTA NUCLEAR · CRESTA ROJA (E1M2/E1M3 sprawling complex)
// ============================================================================
function buildSector2(): SectorDef {
  const m = createMapCanvas(38, 38, 3);

  // South-East start dock -> turns West -> North up center-west ramp
  carveRoom(m, 24, 31, 35, 35, 0, false);
  carveRoom(m, 14, 29, 25, 35, 0, false);
  carveRoom(m, 14, 24, 20, 29, 1, false);

  // West Open Snow Basin & Twin Catwalk
  carveRoom(m, 2, 12, 13, 27, 1, false);
  setElevRect(m, 4, 15, 11, 22, 2);
  setWallRect(m, 6, 18, 8, 19, 2); // Hazard pylon cover

  // Central Reactor Conduit Core (roofed 14x14 chamber, elev 2)
  carveRoom(m, 15, 13, 27, 23, 2, true);
  carveRoom(m, 12, 16, 15, 20, 2, true); // West doorway
  setWallRect(m, 18, 16, 19, 17, 4);
  setWallRect(m, 23, 16, 24, 17, 4);
  setWallRect(m, 18, 20, 19, 21, 4);
  setWallRect(m, 23, 20, 24, 21, 4);

  // East Barracks Wing (roofed, elev 2 -> 3)
  carveRoom(m, 29, 11, 35, 27, 2, true);
  carveRoom(m, 27, 16, 29, 20, 2, true); // East doorway from reactor
  setWallRect(m, 36, 11, 36, 27, 6); // Red banner lined corridor wall
  setElevRect(m, 29, 11, 35, 15, 3, true);

  // North Overlook Gallery & Reactor Vault (roofed, elev 3 -> 4)
  carveRoom(m, 4, 3, 34, 10, 3, true);
  carveRoom(m, 5, 10, 10, 13, 2, false); // West stairs up to North gallery
  carveRoom(m, 20, 10, 24, 13, 3, true);  // Center reactor stairs
  carveRoom(m, 30, 10, 34, 12, 3, true);  // East stairs
  setElevRect(m, 3, 2, 14, 8, 4, true);   // Summit North-West exit vault
  setWallRect(m, 1, 1, 36, 1, 1);
  setWallRect(m, 16, 2, 16, 2, 6);
  setWallRect(m, 24, 2, 24, 2, 6);
  setWallRect(m, 6, 2, 6, 2, 6);
  m.grid[2 * m.width + 4] = 9; // Exit switch
  carveRoom(m, 4, 3, 14, 8, 4, true);

  return finalizeSector(
    2,
    'PLANTA NUCLEAR · CRESTA ROJA',
    'Infiltra el reactor central y alcanza la bóveda superior',
    0xff7a5f4c,
    2,
    m,
    { x: 32.5, y: 33.0, angle: Math.PI },
    { x: 4.5, y: 3.5 },
    [
      // Spawn sightline stops at West wall x=13; all enemies are North of y=24
      { kind: 'trooper', x: 17.0, y: 24.5 },
      { kind: 'pinky', x: 9.5, y: 23.5 },
      { kind: 'imp', x: 4.5, y: 16.5 },
      { kind: 'pinky', x: 16.5, y: 18.5 },
      { kind: 'baron', x: 21.0, y: 14.5 },
      { kind: 'trooper', x: 32.0, y: 20.5 },
      { kind: 'imp', x: 32.0, y: 13.5 },
      // North Gallery
      { kind: 'imp', x: 22.0, y: 6.5 },
      { kind: 'baron', x: 7.0, y: 5.5 },
    ],
    [
      { kind: 'shells', x: 20.5, y: 33.0 },
      { kind: 'armor', x: 17.0, y: 31.0 },
      { kind: 'barrel', x: 11.5, y: 21.0 },
      { kind: 'medkit', x: 4.0, y: 24.5 },
      { kind: 'chaingun', x: 9.5, y: 14.0 },
      { kind: 'barrel', x: 21.0, y: 18.5 },
      { kind: 'cells', x: 26.0, y: 14.5 },
      { kind: 'medkit', x: 32.0, y: 25.5 },
      { kind: 'plasma', x: 32.0, y: 15.5 },
      { kind: 'shells', x: 25.0, y: 4.5 },
      { kind: 'armor', x: 14.0, y: 4.5 },
      { kind: 'medkit', x: 10.0, y: 4.5 },
    ],
    [
      { x: 15.2, y: 25.5 },
      { x: 19.8, y: 25.5 },
      { x: 15.5, y: 13.5 },
      { x: 26.5, y: 13.5 },
      { x: 29.8, y: 22.0 },
      { x: 29.8, y: 12.0 },
      { x: 12.5, y: 4.2 },
      { x: 5.8, y: 6.5 },
    ]
  );
}

// ============================================================================
// SECTOR 3 (38x38): BASTIÓN DEMONÍACO · FRONTERA ROJA (War-banner siege stronghold)
// ============================================================================
function buildSector3(): SectorDef {
  const m = createMapCanvas(38, 38, 5);

  // South Siege Entry Hall (player shielded behind outer gatehouse wall)
  carveRoom(m, 14, 31, 24, 35, 0, true);
  carveRoom(m, 24, 29, 31, 35, 0, false); // East gatehouse turn
  carveRoom(m, 26, 26, 31, 30, 1, false);

  // Massive Outer Siege Courtyard (elev 1, open red sky)
  carveRoom(m, 3, 17, 34, 26, 1, false);
  setElevRect(m, 11, 19, 26, 24, 2); // Central raised siege dais
  setWallRect(m, 8, 20, 9, 22, 6);   // Bannered flank obelisks
  setWallRect(m, 28, 20, 29, 22, 6);

  // West Bastion Tower & Armory (roofed, elev 2)
  carveRoom(m, 2, 6, 9, 17, 2, true);
  setWallRect(m, 1, 6, 1, 17, 6);

  // East Bastion Tower & Shrine (roofed, elev 2)
  carveRoom(m, 28, 6, 35, 17, 2, true);
  setWallRect(m, 36, 6, 36, 17, 6);

  // Center War-Bridge connecting courtyard to Inner Keep (elev 3)
  carveRoom(m, 15, 11, 22, 18, 2, false);
  setElevRect(m, 15, 11, 22, 14, 3, false);

  // North Inner Keep & Throne Gate (roofed, elev 3 -> 4)
  carveRoom(m, 6, 2, 31, 10, 3, true);
  carveRoom(m, 8, 7, 11, 11, 2, true);  // West tower connector
  carveRoom(m, 26, 7, 29, 11, 2, true); // East tower connector
  setElevRect(m, 13, 2, 24, 7, 4, true);
  setWallRect(m, 11, 2, 12, 4, 6);
  setWallRect(m, 25, 2, 26, 4, 6);
  m.grid[1 * m.width + 19] = 9; // Exit switch at Keep North Altar

  return finalizeSector(
    3,
    'BASTIÓN DEMONÍACO · FRONTERA ROJA',
    'Asalta el bastión cercado por los estandartes rojos del ejército demoníaco',
    0xff5f3b4a,
    0,
    m,
    { x: 16.5, y: 33.5, angle: 0 },
    { x: 19.5, y: 2.5 },
    [
      // Guarded past gatehouse turn (>10 tiles, blocked by wall y=27..30)
      { kind: 'trooper', x: 22.5, y: 23.0 },
      { kind: 'imp', x: 15.5, y: 23.0 },
      { kind: 'pinky', x: 5.5, y: 21.5 },
      { kind: 'imp', x: 32.0, y: 21.5 },
      // Bastion Towers
      { kind: 'pinky', x: 5.5, y: 11.5 },
      { kind: 'imp', x: 31.5, y: 11.5 },
      // War-Bridge & Keep
      { kind: 'baron', x: 18.5, y: 13.5 },
      { kind: 'imp', x: 13.0, y: 6.5 },
      { kind: 'baron', x: 21.5, y: 4.5 },
    ],
    [
      { kind: 'shells', x: 22.0, y: 33.5 },
      { kind: 'armor', x: 28.5, y: 32.5 },
      { kind: 'barrel', x: 21.5, y: 21.5 },
      { kind: 'barrel', x: 15.5, y: 21.5 },
      { kind: 'medkit', x: 18.5, y: 24.5 },
      { kind: 'chaingun', x: 5.5, y: 11.5 },
      { kind: 'cells', x: 31.5, y: 11.5 },
      { kind: 'plasma', x: 5.5, y: 7.5 },
      { kind: 'medkit', x: 31.5, y: 7.5 },
      { kind: 'armor', x: 18.5, y: 9.0 },
      { kind: 'shells', x: 14.5, y: 4.0 },
      { kind: 'medkit', x: 23.5, y: 4.0 },
    ],
    [
      { x: 25.2, y: 25.2 },
      { x: 32.5, y: 25.2 },
      { x: 11.5, y: 24.5 },
      { x: 25.5, y: 24.5 },
      { x: 11.5, y: 18.5 },
      { x: 25.5, y: 18.5 },
      { x: 15.8, y: 15.5 },
      { x: 21.2, y: 15.5 },
      { x: 14.5, y: 3.5 },
      { x: 23.5, y: 3.5 },
    ]
  );
}

// ============================================================================
// SECTOR 4 (40x40): CIUDADELA DE SANGRE · FORTALEZA (40x40 Cathedral Fortress)
// ============================================================================
function buildSector4(): SectorDef {
  const m = createMapCanvas(40, 40, 5);

  // South Approach Canyon (start protected behind southern colonnade)
  carveRoom(m, 2, 33, 14, 37, 0, false);
  carveRoom(m, 14, 30, 25, 37, 0, false);
  setElevRect(m, 16, 30, 23, 32, 1);

  // Grand Cathedral Nave (wide 18x17 hall, elev 1 -> 2, roofed)
  carveRoom(m, 11, 13, 28, 29, 1, true);
  setElevRect(m, 15, 15, 24, 25, 2, true);
  // Twin interior demonic colonnades (walls 5 & 6)
  setWallRect(m, 14, 22, 14, 23, 6);
  setWallRect(m, 25, 22, 25, 23, 6);
  setWallRect(m, 14, 16, 14, 17, 5);
  setWallRect(m, 25, 16, 25, 17, 5);

  // West Crypt Flanking Wing (roofed, elev 2)
  carveRoom(m, 2, 10, 9, 28, 2, true);
  carveRoom(m, 9, 24, 11, 27, 2, true);
  carveRoom(m, 9, 14, 11, 18, 2, true);
  setWallRect(m, 1, 10, 1, 28, 6);

  // East Arsenal Flanking Wing (roofed, elev 2)
  carveRoom(m, 30, 10, 37, 28, 2, true);
  carveRoom(m, 28, 24, 30, 27, 2, true);
  carveRoom(m, 28, 14, 30, 18, 2, true);
  setWallRect(m, 38, 10, 38, 28, 6);

  // North High Ramparts & Blood Altar (open red sky -> elevated Exit Altar)
  carveRoom(m, 4, 2, 35, 11, 3, false);
  carveRoom(m, 16, 11, 23, 13, 2, false); // Grand stair to ramparts
  carveRoom(m, 4, 9, 8, 11, 2, false);
  carveRoom(m, 31, 9, 35, 11, 2, false);
  setElevRect(m, 13, 2, 26, 7, 4, true);
  setWallRect(m, 12, 2, 12, 4, 6);
  setWallRect(m, 27, 2, 27, 4, 6);
  m.grid[1 * m.width + 20] = 9; // Exit Gate

  return finalizeSector(
    4,
    'CIUDADELA DE SANGRE · FORTALEZA',
    'Rompe las líneas de la catedral demoníaca rumbo al trono del Cyberdemon',
    0xff48283e,
    0,
    m,
    { x: 4.5, y: 35.0, angle: 0 },
    { x: 20.5, y: 2.5 },
    [
      // Spawn protected by canyon wall y=30..32 x=1..13
      { kind: 'trooper', x: 19.5, y: 27.5 },
      { kind: 'imp', x: 12.5, y: 20.0 },
      { kind: 'pinky', x: 27.0, y: 20.0 },
      { kind: 'baron', x: 19.5, y: 15.5 },
      // West Crypt & East Arsenal
      { kind: 'pinky', x: 5.5, y: 19.5 },
      { kind: 'imp', x: 33.5, y: 19.5 },
      // North Ramparts & Blood Altar
      { kind: 'trooper', x: 9.5, y: 6.5 },
      { kind: 'imp', x: 30.0, y: 6.5 },
      { kind: 'baron', x: 16.5, y: 4.5 },
      { kind: 'baron', x: 23.5, y: 4.5 },
    ],
    [
      { kind: 'shells', x: 11.5, y: 35.0 },
      { kind: 'armor', x: 19.5, y: 34.0 },
      { kind: 'barrel', x: 16.5, y: 24.0 },
      { kind: 'barrel', x: 22.5, y: 24.0 },
      { kind: 'medkit', x: 19.5, y: 19.0 },
      { kind: 'chaingun', x: 5.5, y: 22.5 },
      { kind: 'cells', x: 5.5, y: 16.5 },
      { kind: 'plasma', x: 33.5, y: 22.5 },
      { kind: 'medkit', x: 33.5, y: 16.5 },
      { kind: 'armor', x: 11.5, y: 4.5 },
      { kind: 'cells', x: 28.5, y: 4.5 },
      { kind: 'shells', x: 19.5, y: 9.5 },
      { kind: 'medkit', x: 19.5, y: 5.0 },
    ],
    [
      { x: 16.0, y: 28.5 },
      { x: 23.0, y: 28.5 },
      { x: 16.0, y: 21.0 },
      { x: 23.0, y: 21.0 },
      { x: 16.0, y: 14.5 },
      { x: 23.0, y: 14.5 },
      { x: 13.5, y: 3.5 },
      { x: 26.0, y: 3.5 },
      { x: 7.0, y: 4.5 },
      { x: 32.5, y: 4.5 },
    ]
  );
}

// ============================================================================
// SECTOR 5 (34x34): ARENA DEL ABISMO (Spacious 1v1 Cyberdemon Colosseum)
// ============================================================================
function buildSector5(): SectorDef {
  const m = createMapCanvas(34, 34, 5);
  // 100% unobstructed pillar-free interior!
  carveRoom(m, 1, 1, 32, 32, 0, false);

  // Outer stepped stone ring + low central boss dais
  setElevRect(m, 1, 1, 32, 32, 2);
  setElevRect(m, 3, 3, 30, 30, 1);
  setElevRect(m, 5, 5, 28, 28, 0);
  setElevRect(m, 13, 8, 20, 14, 1);

  // Alternate red demonic army banners ('6') along the outer colosseum walls
  for (let i = 4; i <= 29; i += 5) {
    m.grid[0 * m.width + i] = 6;
    m.grid[33 * m.width + i] = 6;
    m.grid[i * m.width + 0] = 6;
    m.grid[i * m.width + 33] = 6;
  }
  // Exit Switch centered on North wall (locked until Cyberdemon falls)
  m.grid[0 * m.width + 17] = 9;

  return finalizeSector(
    5,
    'ARENA DEL ABISMO',
    'Arena abierta contra el Cyberdemon — derrota al titán para desbloquear la salida',
    0xff4e345c,
    0,
    m,
    { x: 17.0, y: 30.5, angle: -Math.PI / 2 },
    { x: 17.5, y: 1.5 },
    [
      // Pure 1v1 Boss Duel: only the towering Cyberdemon!
      { kind: 'cyberdemon', x: 17.0, y: 8.5 },
    ],
    [
      { kind: 'armor', x: 17.0, y: 27.5 },
      { kind: 'medkit', x: 3.0, y: 17.0 },
      { kind: 'cells', x: 3.0, y: 9.0 },
      { kind: 'shells', x: 3.0, y: 25.0 },
      { kind: 'medkit', x: 31.0, y: 17.0 },
      { kind: 'bullets', x: 31.0, y: 9.0 },
      { kind: 'armor', x: 31.0, y: 25.0 },
      { kind: 'cells', x: 10.5, y: 3.0 },
      { kind: 'medkit', x: 23.5, y: 3.0 },
      { kind: 'barrel', x: 7.5, y: 17.0 },
      { kind: 'barrel', x: 26.5, y: 17.0 },
    ],
    [
      { x: 2.2, y: 6.0 },
      { x: 2.2, y: 14.0 },
      { x: 2.2, y: 22.0 },
      { x: 2.2, y: 29.0 },
      { x: 31.8, y: 6.0 },
      { x: 31.8, y: 14.0 },
      { x: 31.8, y: 22.0 },
      { x: 31.8, y: 29.0 },
      { x: 13.5, y: 2.2 },
      { x: 20.5, y: 2.2 },
    ],
    true
  );
}

// ============================================================================
// CLICHE SURVIVOR HELL ARENA (34x34): INFIERNO ABISAL (Volcanic obsidian & magma)
// ============================================================================
function buildHellArenaSector(): SectorDef {
  const m = createMapCanvas(34, 34, 7);
  // 100% unobstructed pillar-free volcanic colosseum
  carveRoom(m, 1, 1, 32, 32, 0, false);

  // Outer stepped obsidian rim + central volcanic dais
  setElevRect(m, 1, 1, 32, 32, 2);
  setElevRect(m, 3, 3, 30, 30, 1);
  setElevRect(m, 5, 5, 28, 28, 0);
  setElevRect(m, 13, 8, 20, 14, 1);

  // Burning demonic banners ('8') along the outer obsidian perimeter
  for (let i = 4; i <= 29; i += 5) {
    m.grid[0 * m.width + i] = 8;
    m.grid[33 * m.width + i] = 8;
    m.grid[i * m.width + 0] = 8;
    m.grid[i * m.width + 33] = 8;
  }

  return finalizeSector(
    5,
    'CLICHE SURVIVOR · INFIERNO',
    'Arena infernal con pentagramas — sobrevive hasta el Señor del Infierno en la Ronda 20',
    0xff0e1058, // Smoky dark crimson-brimstone sky (R=88, G=16, B=14)
    3,          // Dedicated cracked volcanic magma floor texture
    m,
    { x: 17.0, y: 30.5, angle: -Math.PI / 2 },
    { x: 17.5, y: 1.5 },
    [],
    [
      { kind: 'armor', x: 17.0, y: 27.5 },
      { kind: 'medkit', x: 3.0, y: 17.0 },
      { kind: 'cells', x: 3.0, y: 9.0 },
      { kind: 'shells', x: 3.0, y: 25.0 },
      { kind: 'medkit', x: 31.0, y: 17.0 },
      { kind: 'bullets', x: 31.0, y: 9.0 },
      { kind: 'armor', x: 31.0, y: 25.0 },
      { kind: 'cells', x: 10.5, y: 3.0 },
      { kind: 'medkit', x: 23.5, y: 3.0 },
      { kind: 'barrel', x: 7.5, y: 17.0 },
      { kind: 'barrel', x: 26.5, y: 17.0 },
    ],
    [
      { x: 2.2, y: 6.0 },
      { x: 2.2, y: 14.0 },
      { x: 2.2, y: 22.0 },
      { x: 2.2, y: 29.0 },
      { x: 31.8, y: 6.0 },
      { x: 31.8, y: 14.0 },
      { x: 31.8, y: 22.0 },
      { x: 31.8, y: 29.0 },
      { x: 13.5, y: 2.2 },
      { x: 20.5, y: 2.2 },
    ],
    true
  );
}

export const HELL_ARENA_SECTOR: SectorDef = buildHellArenaSector();

export const SECTORS: SectorDef[] = [
  buildSector1(),
  buildSector2(),
  buildSector3(),
  buildSector4(),
  buildSector5(),
];
