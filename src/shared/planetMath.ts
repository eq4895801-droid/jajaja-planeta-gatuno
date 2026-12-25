import type { SeasonId, SurfaceType, Vec3Tuple } from './types';

export const PLANET_RADIUS = 140;
export const GRAVITY_ACCEL = 22;
export const DAY_CYCLE_SECONDS = 480; // 8-minute slow realistic full day/night cycle (planet axial spin)
export const INITIAL_TIME_OFFSET_SEC = 105; // Start in bright late morning

// Physical Sun & Moon (scaled larger and placed farther so apparent sky size stays identical!)
export const SUN_BASE_DIST = 2600;       // Orbit perihelion ~2314 (summer) to aphelion ~2886 (winter)
export const SUN_ORBIT_ECC = 0.11;
export const SUN_RADIUS = 76.7;          // 76.7 / 2600 ≈ 0.0295 (matches old 18 / 610 apparent size)

export const MOON_ORBIT_DIST = 1480;     // Orbits cleanly around the night side of the planet
export const MOON_RADIUS = 38.8;         // 38.8 / 1480 ≈ 0.0262 (matches old 16 / 610 apparent size)
export const MOON_GRAVITY_ACCEL = 1.62;  // Real gentle lunar gravity (never disturbs planet gravity)
export const MOON_GRAVITY_RANGE = 240;

// Open-top 7-seat hover-ship physics & geometry constants (shared client + server!)
export const SHIP_GRAVITY_MAX_ALT = 95;  // Altitude above terrain where planet gravity reaches 0 (outer space!)
export const SHIP_GRAVITY_ACCEL = 15.5;  // Weighty natural downward pull inside planet atmosphere
export const SHIP_HULL_HALF_W = 2.35;    // Width 4.70 (fits 3 cats comfortably side-by-side)
export const SHIP_HULL_HALF_L = 3.95;    // Length 7.90 (driver console + 2 passenger rows)
export const SHIP_DECK_Y = 0.72;         // Solid walkable open floor height above landing skids
export const SHIP_WALL_Y = 1.42;         // Low sculpted open-top rim wall (no roof!)

// Seasons: 1 full real month (30 days) per season, 4 months per planetary year
export const SEASON_DURATION_SECONDS = 30 * 86400; // 2,592,000 s per season
export const YEAR_SECONDS = SEASON_DURATION_SECONDS * 4; // 10,368,000 s per full orbit
// Start right in lively Spring with blossoms, fruits & potatoes ready
export const INITIAL_SEASON_OFFSET_SEC = SEASON_DURATION_SECONDS * 0.35;

export interface SeasonState {
  seasonId: SeasonId;
  seasonLabel: 'Primavera' | 'Verano' | 'Otoño' | 'Invierno';
  yearIndex: number;
  seasonFloat: number;     // [0..4): 0-1 spring, 1-2 summer, 2-3 autumn, 3-4 winter
  springWeight: number;
  summerWeight: number;
  autumnWeight: number;
  winterWeight: number;
  sunDistance: number;     // Physical planet-to-Sun distance (closest in summer!)
  heatFactor: number;      // [0..1] warmth peaking in summer
  clearSkyFactor: number;  // [0..1] always clear in summer
  yellowingFactor: number; // [0..1] gradual variable dry yellowing patches in summer
  bareFactor: number;      // [0..1] smooth leaf shedding progress across autumn -> bare winter -> spring bloom
  autumnColorFactor: number; // [0..1] golden/amber/copper leaf color shift
  fallingLeafRate: number; // [0..1] continuous autumn falling leaves
  rainFactor: number;      // [0..1] winter rain
  windFactor: number;      // [0..1] seasonal wind (calm summer, breezy autumn, windy winter)
  useWinterCitrus: boolean; // True in winter: trees bear oranges & lemons
  potatoesActive: boolean;  // Potatoes grow strongly outside deep winter
}

export interface PlanetTreeData {
  id: number;
  dir: Vec3Tuple;
  trunkRadius: number;
  trunkHeight: number;
  canopyRadius: number;
  tiltX: number;
  tiltZ: number;
  hueShift: number;
}

export interface PlanetTrampolineData {
  id: number;
  dir: Vec3Tuple;
  radius: number;
  heightOffset: number;
}

export interface PlanetTowerData {
  id: number;
  dir: Vec3Tuple;
  pillarRadius: number;
  height: number;
  platformRadius: number;
  platformThickness: number;
}

export interface PlanetRockData {
  id: number;
  dir: Vec3Tuple;
  radius: number;
  squashY: number;
  rotY: number;
}

export interface PlanetPondData {
  id: number;
  dir: Vec3Tuple;
  radius: number;
  surfaceRadius: number;
}

export interface PlanetYarnSpawnData {
  id: number;
  dir: Vec3Tuple;
  radius: number;
  color: string;
}

export interface PlanetSeesawData {
  id: number;
  dir: Vec3Tuple;
  yaw: number;          // orientation around local planet normal
  beamHalfLength: number;
  pivotHeight: number;
}

export interface PlanetSwingData {
  id: number;
  dir: Vec3Tuple;
  yaw: number;
  width: number;        // distance between the 2 tall dark-pink vertical tubes
  levelHeights: [number, number, number]; // horizontal bar heights (up to ~11 cats high)
}

export interface PlanetSlideTowerData {
  id: number;
  dir: Vec3Tuple;
  yaw: number;
  platformHeight: number; // ~15 cats high
  platformSize: number;
}

export interface PlanetShipSpawnData {
  id: number;
  dir: Vec3Tuple;
  yaw: number;
  baseColor: string;
  accentColor: string;
  seatColor: string;
  trimColor: string;
}

export interface PlanetHouseData {
  id: number;
  name: string;
  keyName: string;
  dir: Vec3Tuple;
  yaw: number;
  wallColor: string;
  trimColor: string;
  roofColor: string;
  keyColor: string;
  keyStyle: 'diamond' | 'round' | 'clover' | 'oval';
}

// Fast deterministic seeded PRNG (Mulberry32)
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Normalize a vector tuple safely.
 */
export function normalizeTuple(x: number, y: number, z: number): Vec3Tuple {
  const len = Math.hypot(x, y, z);
  if (len < 1e-6) return { x: 0, y: 1, z: 0 };
  return { x: x / len, y: y / len, z: z / len };
}

/**
 * Project local flat coordinates (x, z) near the North Pole (0, 1, 0) onto a unit sphere direction.
 * This preserves the exact original hill coordinates & prop layout at the spawn hemisphere!
 */
export function localNorthToDir(x: number, z: number): Vec3Tuple {
  const dist = Math.hypot(x, z);
  const angle = dist / PLANET_RADIUS;
  if (dist < 1e-5) return { x: 0, y: 1, z: 0 };
  const s = Math.sin(angle);
  return {
    x: (x / dist) * s,
    y: Math.cos(angle),
    z: (z / dist) * s,
  };
}

/**
 * Smooth 3D value noise / trigonometric FBM for seamless spherical planet terrain outside the original central zone.
 */
function sphericalFbm(nx: number, ny: number, nz: number): number {
  const a =
    Math.sin(nx * 5.2 + ny * 3.1) * Math.cos(nz * 4.8 - nx * 2.4) * 5.8 +
    Math.sin(nz * 9.3 + nx * 6.7) * Math.sin(ny * 8.4 - nz * 4.2) * 2.6 +
    Math.cos(nx * 15.1 - nz * 11.4 + ny * 7.2) * 1.15;
  const ridge = Math.pow(Math.abs(Math.sin(nx * 2.6 + nz * 2.3) * Math.cos(ny * 2.9 - nx * 1.8)), 1.6) * 14.0;
  return a + ridge - 4.0;
}

// Pond center matching original (30, 30) in the North Pole meadow
export const MAIN_POND_DIR = localNorthToDir(30, 30);
export const MAIN_POND_ARC_RADIUS = 14.5;
export const HOUSE_VILLAGE_DIR = localNorthToDir(0, 132);

/**
 * Compute elevation offset above PLANET_RADIUS for any unit direction (nx, ny, nz).
 * At the North Pole zone (distance < 65 units), preserves the EXACT original hills from the HTML game:
 *   hill1 = sin(x*0.035)*cos(z*0.035)*5.0
 *   hill2 = sin(x*0.07+1.2)*sin(z*0.06-0.5)*2.2
 *   + gentle mountain ridge transition smoothly blending into the full spherical planet!
 */
export function getPlanetElevation(nx: number, ny: number, nz: number): number {
  const len = Math.hypot(nx, ny, nz) || 1;
  const dx = nx / len;
  const dy = ny / len;
  const dz = nz / len;

  // Arc distance from North Pole in world units
  const arcAngle = Math.acos(Math.max(-1, Math.min(1, dy)));
  const arcDist = arcAngle * PLANET_RADIUS;

  // Exact original tangent coordinates near the North Pole
  const planarDist = Math.hypot(dx, dz);
  const tx = planarDist > 1e-6 ? (dx / planarDist) * arcDist : 0;
  const tz = planarDist > 1e-6 ? (dz / planarDist) * arcDist : 0;

  // Exact original central hills formula (unchanged!)
  const hill1 = Math.sin(tx * 0.035) * Math.cos(tz * 0.035) * 5.0;
  const hill2 = Math.sin(tx * 0.07 + 1.2) * Math.sin(tz * 0.06 - 0.5) * 2.2;
  let originalMountain = 0;
  if (arcDist > 50) {
    const factor = Math.min(1, (arcDist - 50) / 55);
    originalMountain = (Math.sin(tx * 0.04) * 5.5 + Math.cos(tz * 0.04) * 5.5 + 8.5) * factor;
  }
  const northHeight = hill1 + hill2 + originalMountain;

  // Seamless planetary terrain all around the sphere
  const sphereHeight = sphericalFbm(dx, dy, dz);

  // Smooth blend from the exact original meadow into the full spherical planet beyond arcDist 65..118
  const blend = smoothstep(68, 120, arcDist);
  let h = northHeight * (1 - blend) + sphereHeight * blend;

  // Carve a gentle natural basin under the main pond so water sits flush without z-fighting
  const pondDot = dx * MAIN_POND_DIR.x + dy * MAIN_POND_DIR.y + dz * MAIN_POND_DIR.z;
  const pondArc = Math.acos(Math.max(-1, Math.min(1, pondDot))) * PLANET_RADIUS;
  if (pondArc < MAIN_POND_ARC_RADIUS + 8) {
    const pondBase = getPondBaseHeightUnbasin();
    const t = 1 - smoothstep(MAIN_POND_ARC_RADIUS - 3, MAIN_POND_ARC_RADIUS + 7, pondArc);
    h = h * (1 - t) + (pondBase - 1.1) * t;
  }

  // Gently flatten the open, treeless meadow clearing for the neighborhood of houses
  const villageDot = dx * HOUSE_VILLAGE_DIR.x + dy * HOUSE_VILLAGE_DIR.y + dz * HOUSE_VILLAGE_DIR.z;
  const villageArc = Math.acos(Math.max(-1, Math.min(1, villageDot))) * PLANET_RADIUS;
  if (villageArc < 78) {
    const flatT = 1 - smoothstep(56, 78, villageArc);
    h = h * (1 - flatT) + 2.2 * flatT;
  }

  return h;
}

function getPondBaseHeightUnbasin(): number {
  const tx = 30;
  const tz = 30;
  return Math.sin(tx * 0.035) * Math.cos(tz * 0.035) * 5.0 + Math.sin(tx * 0.07 + 1.2) * Math.sin(tz * 0.06 - 0.5) * 2.2;
}

export const MAIN_POND_SURFACE_RADIUS = PLANET_RADIUS + getPondBaseHeightUnbasin() - 0.15;

export function getPlanetSurfaceRadius(nx: number, ny: number, nz: number): number {
  return PLANET_RADIUS + getPlanetElevation(nx, ny, nz);
}

/**
 * Determine terrain normal using central finite differences in tangent space.
 */
export function getPlanetTerrainNormal(nx: number, ny: number, nz: number): Vec3Tuple {
  const n = normalizeTuple(nx, ny, nz);
  const eps = 0.008;
  // Build tangent basis around n
  const ref = Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const t1Raw = {
    x: ref.y * n.z - ref.z * n.y,
    y: ref.z * n.x - ref.x * n.z,
    z: ref.x * n.y - ref.y * n.x,
  };
  const t1 = normalizeTuple(t1Raw.x, t1Raw.y, t1Raw.z);
  const t2 = {
    x: n.y * t1.z - n.z * t1.y,
    y: n.z * t1.x - n.x * t1.z,
    z: n.x * t1.y - n.y * t1.x,
  };

  const p0 = normalizeTuple(n.x + t1.x * eps, n.y + t1.y * eps, n.z + t1.z * eps);
  const p1 = normalizeTuple(n.x - t1.x * eps, n.y - t1.y * eps, n.z - t1.z * eps);
  const q0 = normalizeTuple(n.x + t2.x * eps, n.y + t2.y * eps, n.z + t2.z * eps);
  const q1 = normalizeTuple(n.x - t2.x * eps, n.y - t2.y * eps, n.z - t2.z * eps);

  const rP0 = getPlanetSurfaceRadius(p0.x, p0.y, p0.z);
  const rP1 = getPlanetSurfaceRadius(p1.x, p1.y, p1.z);
  const rQ0 = getPlanetSurfaceRadius(q0.x, q0.y, q0.z);
  const rQ1 = getPlanetSurfaceRadius(q1.x, q1.y, q1.z);

  const stepWorld = 2 * eps * PLANET_RADIUS;
  const v1 = {
    x: (p0.x * rP0 - p1.x * rP1) / stepWorld,
    y: (p0.y * rP0 - p1.y * rP1) / stepWorld,
    z: (p0.z * rP0 - p1.z * rP1) / stepWorld,
  };
  const v2 = {
    x: (q0.x * rQ0 - q1.x * rQ1) / stepWorld,
    y: (q0.y * rQ0 - q1.y * rQ1) / stepWorld,
    z: (q0.z * rQ0 - q1.z * rQ1) / stepWorld,
  };

  // Cross v1 x v2 pointing outward
  let cx = v1.y * v2.z - v1.z * v2.y;
  let cy = v1.z * v2.x - v1.x * v2.z;
  let cz = v1.x * v2.y - v1.y * v2.x;
  if (cx * n.x + cy * n.y + cz * n.z < 0) {
    cx = -cx;
    cy = -cy;
    cz = -cz;
  }
  return normalizeTuple(cx, cy, cz);
}

/**
 * Determine ground surface material type for realistic footsteps and vertex tinting.
 */
export function getSurfaceTypeAt(nx: number, ny: number, nz: number): SurfaceType {
  const dir = normalizeTuple(nx, ny, nz);
  // Check pond water
  const pondDot = dir.x * MAIN_POND_DIR.x + dir.y * MAIN_POND_DIR.y + dir.z * MAIN_POND_DIR.z;
  const pondArc = Math.acos(Math.max(-1, Math.min(1, pondDot))) * PLANET_RADIUS;
  if (pondArc < MAIN_POND_ARC_RADIUS - 0.6) {
    return 'water';
  }

  const elev = getPlanetElevation(dir.x, dir.y, dir.z);
  const normal = getPlanetTerrainNormal(dir.x, dir.y, dir.z);
  const slopeDot = normal.x * dir.x + normal.y * dir.y + normal.z * dir.z;

  if (slopeDot < 0.89 || elev > 7.8) {
    return 'rock';
  }

  const patch = Math.sin(dir.x * 16.0 + dir.z * 11.0) * Math.cos(dir.y * 14.0 - dir.x * 9.0);
  if (patch > 0.12 && elev < 5.5) {
    return 'grass';
  }
  return 'dirt';
}

/**
 * Deterministic prop generation across the entire spherical planet.
 * Guarantees server and client share identical obstacle coordinates.
 */
export interface PlanetPotatoPlantData {
  id: number;
  dir: Vec3Tuple;
  tuberCount: number;
  rotY: number;
}

export function generatePlanetProps(): {
  trees: PlanetTreeData[];
  trampolines: PlanetTrampolineData[];
  towers: PlanetTowerData[];
  rocks: PlanetRockData[];
  ponds: PlanetPondData[];
  yarnSpawns: PlanetYarnSpawnData[];
  potatoPlants: PlanetPotatoPlantData[];
  seesaws: PlanetSeesawData[];
  swings: PlanetSwingData[];
  slideTowers: PlanetSlideTowerData[];
  ships: PlanetShipSpawnData[];
  houses: PlanetHouseData[];
} {
  const rng = createRng(20260401);

  const trees: PlanetTreeData[] = [];
  const trampolines: PlanetTrampolineData[] = [
    { id: 0, dir: localNorthToDir(-20, -20), radius: 3.5, heightOffset: 0.95 },
    { id: 1, dir: localNorthToDir(25, -15), radius: 3.5, heightOffset: 0.95 },
    { id: 2, dir: localNorthToDir(0, 35), radius: 3.5, heightOffset: 0.95 },
    // Extra trampolines on opposite sides of the planet so exploring everywhere is fun!
    { id: 3, dir: normalizeTuple(0.88, 0.15, -0.45), radius: 3.5, heightOffset: 0.95 },
    { id: 4, dir: normalizeTuple(-0.85, -0.22, 0.48), radius: 3.5, heightOffset: 0.95 },
    { id: 5, dir: normalizeTuple(0.12, -0.96, -0.24), radius: 3.5, heightOffset: 0.95 },
  ];

  const towers: PlanetTowerData[] = [];
  for (let i = 0; i < 5; i++) {
    const tx = (i - 2) * 22;
    const tz = -40 + (i % 2) * 15;
    towers.push({
      id: i,
      dir: localNorthToDir(tx, tz),
      pillarRadius: 0.72,
      height: 6.2 + i * 1.4,
      platformRadius: 3.6,
      platformThickness: 0.45,
    });
  }
  // Additional lookout towers across the other hemispheres
  const extraTowerDirs = [
    normalizeTuple(0.92, -0.25, 0.30),
    normalizeTuple(-0.90, 0.18, -0.39),
    normalizeTuple(-0.18, -0.92, 0.34),
  ];
  extraTowerDirs.forEach((d, idx) => {
    towers.push({
      id: 5 + idx,
      dir: d,
      pillarRadius: 0.75,
      height: 7.0 + idx * 1.2,
      platformRadius: 3.8,
      platformThickness: 0.45,
    });
  });

  const ponds: PlanetPondData[] = [
    {
      id: 0,
      dir: MAIN_POND_DIR,
      radius: MAIN_POND_ARC_RADIUS,
      surfaceRadius: MAIN_POND_SURFACE_RADIUS,
    },
  ];

  // 3-seat-per-end Gold & Burgundy Seesaws (several places across the planet, several near swings!)
  const seesaws: PlanetSeesawData[] = [
    { id: 0, dir: localNorthToDir(-18, 12), yaw: 0.35, beamHalfLength: 6.2, pivotHeight: 2.15 },
    { id: 1, dir: localNorthToDir(-42, 24), yaw: -0.55, beamHalfLength: 6.2, pivotHeight: 2.15 },
    { id: 2, dir: localNorthToDir(36, 2), yaw: 1.05, beamHalfLength: 6.2, pivotHeight: 2.15 },
    { id: 3, dir: normalizeTuple(0.80, 0.34, 0.49), yaw: 0.42, beamHalfLength: 6.2, pivotHeight: 2.15 },
    { id: 4, dir: normalizeTuple(-0.76, -0.32, -0.56), yaw: -0.78, beamHalfLength: 6.2, pivotHeight: 2.15 },
    { id: 5, dir: normalizeTuple(0.18, -0.84, 0.51), yaw: 0.15, beamHalfLength: 6.2, pivotHeight: 2.15 },
  ];

  // Towering 3-tier Dark-Pink Metallic Swings (~11 cats tall = ~18.6 units high!)
  const swings: PlanetSwingData[] = [
    {
      id: 0,
      dir: localNorthToDir(-33, 8),
      yaw: 0.25,
      width: 11.4,
      levelHeights: [6.2, 12.2, 18.2],
    },
    {
      id: 1,
      dir: normalizeTuple(0.71, 0.30, 0.63),
      yaw: -0.32,
      width: 11.4,
      levelHeights: [6.2, 12.2, 18.2],
    },
    {
      id: 2,
      dir: normalizeTuple(-0.69, -0.38, -0.61),
      yaw: 0.64,
      width: 11.4,
      levelHeights: [6.2, 12.2, 18.2],
    },
  ];

  // Monumental Dual-Slide Towers (~15 cats tall = ~24.8 units high!)
  // Real switchback staircase + rock-solid top deck + curved burgundy/pink-spot slide + straight slide
  const slideTowers: PlanetSlideTowerData[] = [
    {
      id: 0,
      dir: localNorthToDir(-22, 36),
      yaw: 0.15,
      platformHeight: 24.8,
      platformSize: 9.2,
    },
    {
      id: 1,
      dir: normalizeTuple(0.62, 0.44, 0.65),
      yaw: -0.8,
      platformHeight: 24.8,
      platformSize: 9.2,
    },
    {
      id: 2,
      dir: normalizeTuple(-0.60, -0.45, -0.66),
      yaw: 1.1,
      platformHeight: 24.8,
      platformSize: 9.2,
    },
  ];

  // Fleet of 10 sleek open-top DARK-PINK metallic hover-ships (6 passenger seats + 1 driver seat)
  // Parked neatly together in 2 parallel rows of 5 on the clear East meadow, each with its own color variation!
  const shipPalettes: Array<{ baseColor: string; accentColor: string; seatColor: string; trimColor: string }> = [
    { baseColor: '#7a1746', accentColor: '#c93878', seatColor: '#4e102e', trimColor: '#dfb476' }, // Deep magenta rose
    { baseColor: '#691235', accentColor: '#b82e66', seatColor: '#420c22', trimColor: '#e0c092' }, // Dark rosewood
    { baseColor: '#8c1953', accentColor: '#d94890', seatColor: '#541032', trimColor: '#d8dde6' }, // Rich berry chrome
    { baseColor: '#5e143e', accentColor: '#a83476', seatColor: '#3b0b27', trimColor: '#d8b07d' }, // Plum velvet pink
    { baseColor: '#841b3d', accentColor: '#cf426e', seatColor: '#510e24', trimColor: '#e2b97e' }, // Raspberry steel
    { baseColor: '#701040', accentColor: '#bc2c73', seatColor: '#460a28', trimColor: '#d4b28a' }, // Wine fuchsia
    { baseColor: '#942152', accentColor: '#e05591', seatColor: '#5c1433', trimColor: '#e5c694' }, // Dark hibiscus metallic
    { baseColor: '#63112d', accentColor: '#b02a58', seatColor: '#3e091b', trimColor: '#cfd5de' }, // Burgundy pink pearl
    { baseColor: '#7e1d5c', accentColor: '#c94ca0', seatColor: '#4d1139', trimColor: '#dfc28c' }, // Orchid dark pink
    { baseColor: '#751538', accentColor: '#c43b6b', seatColor: '#490c23', trimColor: '#e3b888' }, // Velvet garnet rose
  ];
  const ships: PlanetShipSpawnData[] = [];
  for (let i = 0; i < 10; i++) {
    const row = Math.floor(i / 5);
    const col = i % 5;
    const x = 50 + col * 7.8;
    const z = row === 0 ? -10 : 4;
    const pal = shipPalettes[i];
    ships.push({
      id: i,
      dir: localNorthToDir(x, z),
      yaw: row === 0 ? Math.PI : 0, // Neat facing parade rows
      baseColor: pal.baseColor,
      accentColor: pal.accentColor,
      seatColor: pal.seatColor,
      trimColor: pal.trimColor,
    });
  }

  // Open treeless neighborhood of 4 similar double-sized spacious houses (2 light purple, 2 dark pink)
  // Placed well south of all slide towers, swings, seesaws, pond & ships on a wide flat meadow at (0, 132)
  const houses: PlanetHouseData[] = [
    {
      id: 0,
      name: 'Casa Lavanda',
      keyName: 'Llave Lavanda',
      dir: localNorthToDir(-25, 112),
      yaw: Math.PI * 0.5,
      wallColor: '#c3a8dd', // Morado claro
      trimColor: '#dfd3ea',
      roofColor: '#483f52',
      keyColor: '#e5be58',  // Gold
      keyStyle: 'diamond',
    },
    {
      id: 1,
      name: 'Casa Rosa',
      keyName: 'Llave Rosa',
      dir: localNorthToDir(25, 112),
      yaw: -Math.PI * 0.5,
      wallColor: '#8d3659', // Rosa oscuro
      trimColor: '#d9c5cd',
      roofColor: '#3f343c',
      keyColor: '#d8dee8',  // Silver
      keyStyle: 'round',
    },
    {
      id: 2,
      name: 'Casa Lila',
      keyName: 'Llave Lila',
      dir: localNorthToDir(-25, 152),
      yaw: Math.PI * 0.5,
      wallColor: '#b797d6', // Morado claro
      trimColor: '#d9cee6',
      roofColor: '#453c4f',
      keyColor: '#d68d6c',  // Rose copper
      keyStyle: 'clover',
    },
    {
      id: 3,
      name: 'Casa Cereza',
      keyName: 'Llave Cereza',
      dir: localNorthToDir(25, 152),
      yaw: -Math.PI * 0.5,
      wallColor: '#7a2b4c', // Rosa oscuro
      trimColor: '#d4bdc6',
      roofColor: '#382f36',
      keyColor: '#c9a36b',  // Antique bronze
      keyStyle: 'oval',
    },
  ];

  // Clear-zone helper so NO trees/rocks/potatoes spawn inside or very near playground structures, ships, or houses!
  const isClear = (dir: Vec3Tuple, minGap: number): boolean => {
    // Keep exact spawn clearing clear
    const spawnDot = dir.y;
    if (Math.acos(Math.max(-1, Math.min(1, spawnDot))) * PLANET_RADIUS < 12) return false;

    for (const p of ponds) {
      const dot = dir.x * p.dir.x + dir.y * p.dir.y + dir.z * p.dir.z;
      if (Math.acos(Math.max(-1, Math.min(1, dot))) * PLANET_RADIUS < p.radius + minGap) return false;
    }
    for (const tr of trampolines) {
      const dot = dir.x * tr.dir.x + dir.y * tr.dir.y + dir.z * tr.dir.z;
      if (Math.acos(Math.max(-1, Math.min(1, dot))) * PLANET_RADIUS < tr.radius + minGap + 1.5) return false;
    }
    for (const tw of towers) {
      const dot = dir.x * tw.dir.x + dir.y * tw.dir.y + dir.z * tw.dir.z;
      if (Math.acos(Math.max(-1, Math.min(1, dot))) * PLANET_RADIUS < tw.platformRadius + minGap + 1.5) return false;
    }
    for (const ss of seesaws) {
      const dot = dir.x * ss.dir.x + dir.y * ss.dir.y + dir.z * ss.dir.z;
      if (Math.acos(Math.max(-1, Math.min(1, dot))) * PLANET_RADIUS < ss.beamHalfLength + minGap + 3.2) return false;
    }
    for (const sw of swings) {
      const dot = dir.x * sw.dir.x + dir.y * sw.dir.y + dir.z * sw.dir.z;
      if (Math.acos(Math.max(-1, Math.min(1, dot))) * PLANET_RADIUS < sw.width * 0.65 + minGap + 4.5) return false;
    }
    for (const st of slideTowers) {
      const dot = dir.x * st.dir.x + dir.y * st.dir.y + dir.z * st.dir.z;
      if (Math.acos(Math.max(-1, Math.min(1, dot))) * PLANET_RADIUS < st.platformSize + 15.0 + minGap) return false;
    }
    for (const sh of ships) {
      const dot = dir.x * sh.dir.x + dir.y * sh.dir.y + dir.z * sh.dir.z;
      if (Math.acos(Math.max(-1, Math.min(1, dot))) * PLANET_RADIUS < 6.8 + minGap) return false;
    }
    // Keep the entire double-sized house village clearing completely open and tree-free
    const vDot = dir.x * HOUSE_VILLAGE_DIR.x + dir.y * HOUSE_VILLAGE_DIR.y + dir.z * HOUSE_VILLAGE_DIR.z;
    if (Math.acos(Math.max(-1, Math.min(1, vDot))) * PLANET_RADIUS < 64 + minGap) return false;
    for (const h of houses) {
      const dot = dir.x * h.dir.x + dir.y * h.dir.y + dir.z * h.dir.z;
      if (Math.acos(Math.max(-1, Math.min(1, dot))) * PLANET_RADIUS < 25 + minGap) return false;
    }
    return true;
  };

  // Preserve dense sakura cherry blossom grove near original North Pole meadow + groves around entire planet
  let treeId = 0;
  for (let attempt = 0; attempt < 900 && trees.length < 180; attempt++) {
    let dir: Vec3Tuple;
    if (attempt < 120) {
      const x = (rng() - 0.5) * 140;
      const z = (rng() - 0.5) * 140;
      dir = localNorthToDir(x, z);
    } else {
      // Uniform distribution over full sphere
      const u = rng() * 2 - 1;
      const theta = rng() * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - u * u));
      dir = { x: r * Math.cos(theta), y: u, z: r * Math.sin(theta) };
    }
    if (!isClear(dir, 3.8)) continue;
    let tooClose = false;
    for (let j = 0; j < trees.length; j++) {
      const dot = dir.x * trees[j].dir.x + dir.y * trees[j].dir.y + dir.z * trees[j].dir.z;
      if (dot > 0.9965) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    trees.push({
      id: treeId++,
      dir,
      trunkRadius: 0.44 + rng() * 0.24,
      trunkHeight: 4.4 + rng() * 2.2,
      canopyRadius: 2.8 + rng() * 1.3,
      tiltX: (rng() - 0.5) * 0.14,
      tiltZ: (rng() - 0.5) * 0.14,
      hueShift: (rng() - 0.5) * 0.08,
    });
  }

  // Natural boulders / stones scattered across planet slopes and ridges
  const rocks: PlanetRockData[] = [];
  let rockId = 0;
  for (let attempt = 0; attempt < 450 && rocks.length < 95; attempt++) {
    const u = rng() * 2 - 1;
    const theta = rng() * Math.PI * 2;
    const r = Math.sqrt(Math.max(0, 1 - u * u));
    const dir = { x: r * Math.cos(theta), y: u, z: r * Math.sin(theta) };
    if (!isClear(dir, 2.5)) continue;

    rocks.push({
      id: rockId++,
      dir,
      radius: 0.85 + rng() * 1.65,
      squashY: 0.58 + rng() * 0.34,
      rotY: rng() * Math.PI * 2,
    });
  }

  // Interactive rolling yarn balls across the planet (including original meadow!)
  const yarnColors = ['#d96b96', '#9b72cf', '#56a3b8', '#d46a6a', '#c99352', '#7ba37e'];
  const yarnSpawns: PlanetYarnSpawnData[] = [];
  for (let i = 0; i < 12; i++) {
    let dir: Vec3Tuple;
    if (i < 6) {
      const ang = (i / 6) * Math.PI * 2 + 0.3;
      const dist = 16 + (i % 3) * 14;
      dir = localNorthToDir(Math.cos(ang) * dist, Math.sin(ang) * dist);
    } else {
      const u = (rng() - 0.5) * 1.8;
      const theta = ((i - 6) / 6) * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - u * u));
      dir = normalizeTuple(r * Math.cos(theta), u, r * Math.sin(theta));
    }
    yarnSpawns.push({
      id: i,
      dir,
      radius: 1.35 + (i % 3) * 0.28,
      color: yarnColors[i % yarnColors.length],
    });
  }

  // Natural potato plants scattered across the meadow (near spawn too!) and planet
  const potatoPlants: PlanetPotatoPlantData[] = [];
  let plantId = 0;
  for (let attempt = 0; attempt < 500 && potatoPlants.length < 56; attempt++) {
    let dir: Vec3Tuple;
    if (attempt < 140) {
      const ang = rng() * Math.PI * 2;
      const dist = 10 + rng() * 48;
      dir = localNorthToDir(Math.cos(ang) * dist, Math.sin(ang) * dist);
    } else {
      const u = rng() * 2 - 1;
      const theta = rng() * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - u * u));
      dir = { x: r * Math.cos(theta), y: u, z: r * Math.sin(theta) };
    }
    if (!isClear(dir, 2.2)) continue;
    let tooClose = false;
    for (let j = 0; j < trees.length; j++) {
      const dot = dir.x * trees[j].dir.x + dir.y * trees[j].dir.y + dir.z * trees[j].dir.z;
      if (dot > 0.9993) {
        tooClose = true;
        break;
      }
    }
    for (let j = 0; j < potatoPlants.length && !tooClose; j++) {
      const dot = dir.x * potatoPlants[j].dir.x + dir.y * potatoPlants[j].dir.y + dir.z * potatoPlants[j].dir.z;
      if (dot > 0.9988) tooClose = true;
    }
    if (tooClose) continue;
    potatoPlants.push({
      id: plantId++,
      dir,
      tuberCount: 2 + Math.floor(rng() * 2),
      rotY: rng() * Math.PI * 2,
    });
  }

  return { trees, trampolines, towers, rocks, ponds, yarnSpawns, potatoPlants, seesaws, swings, slideTowers, ships, houses };
}

/**
 * Baby cats (joinOrder > 6) start small (~0.56x) and grow smoothly over ~4 real days to full adult size (1.0x).
 * Existing cats and the first 6 cats always remain full adult size (1.0x) while their real age keeps counting infinitely.
 */
export const BABY_GROWTH_SECONDS = 4 * 86400;

export function computeCatGrowthScale(
  bornAtMs: number,
  isBabyStart: boolean | undefined,
  nowMs: number,
  strength = 0,
): number {
  if (!isBabyStart) return 1.0;
  const elapsedSec = Math.max(0, (nowMs - bornAtMs) / 1000);
  // Subtle healthy growth bonus from nutrition/strength (never instant — still takes days!)
  const timeProgress = Math.min(1, elapsedSec / BABY_GROWTH_SECONDS);
  const strengthBonus = Math.min(0.08, Math.max(0, strength) * 0.0012);
  const progress = Math.min(1, timeProgress + strengthBonus * (0.25 + 0.75 * timeProgress));
  return 0.56 + progress * 0.44;
}

export function getCatLifeStageLabel(growthScale: number): string {
  if (growthScale < 0.72) return 'Bebé';
  if (growthScale < 0.94) return 'Joven';
  return 'Adulto';
}

/**
 * Formats a cat's exact live age from second 1 infinitely: seconds -> minutes -> hours -> days -> weeks -> months -> years.
 */
export function formatCatAgeSpanish(bornAtMs: number, nowMs: number): string {
  const totalSec = Math.max(1, Math.floor((nowMs - bornAtMs) / 1000));
  if (totalSec < 60) {
    return `${totalSec} ${totalSec === 1 ? 'seg' : 'seg'}`;
  }
  const totalMin = Math.floor(totalSec / 60);
  if (totalMin < 60) {
    return `${totalMin} ${totalMin === 1 ? 'minuto' : 'minutos'}`;
  }
  const totalHours = Math.floor(totalMin / 60);
  if (totalHours < 24) {
    const remMin = totalMin % 60;
    return remMin > 0 && totalHours < 6
      ? `${totalHours} h ${remMin} min`
      : `${totalHours} ${totalHours === 1 ? 'hora' : 'horas'}`;
  }
  const totalDays = Math.floor(totalHours / 24);
  if (totalDays < 7) {
    return `${totalDays} ${totalDays === 1 ? 'día' : 'días'}`;
  }
  if (totalDays < 30) {
    const weeks = Math.floor(totalDays / 7);
    const remDays = totalDays % 7;
    return remDays > 0
      ? `${weeks} ${weeks === 1 ? 'semana' : 'semanas'} ${remDays} d`
      : `${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`;
  }
  if (totalDays < 365) {
    const months = Math.floor(totalDays / 30);
    return `${months} ${months === 1 ? 'mes' : 'meses'}`;
  }
  const years = Math.floor(totalDays / 365);
  const remMonths = Math.floor((totalDays % 365) / 30);
  return remMonths > 0
    ? `${years} ${years === 1 ? 'año' : 'años'} ${remMonths} ${remMonths === 1 ? 'mes' : 'meses'}`
    : `${years} ${years === 1 ? 'año' : 'años'}`;
}

/**
 * Shared irregular FBM cloud density function used simultaneously by:
 *  - Cloud dome shaders/visuals
 *  - Sunlight / moonlight diffusion & shadow softness modulation
 *  - Wind audio intensity swell
 * Returns density in [0, 1] where 0 = crystal clear sky, 1 = dense overcast cloud bank.
 */
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * Shared seasonal state driven strictly from the server world clock.
 * Every player worldwide sees the EXACT same season, foliage, yellowing, rain, wind & orbit.
 * Transitions between all 4 1-month seasons are smooth and gradual (never abrupt).
 */
export function getSeasonState(worldElapsedSec: number): SeasonState {
  const totalSec = Math.max(0, worldElapsedSec) + INITIAL_SEASON_OFFSET_SEC;
  const yearIndex = Math.floor(totalSec / YEAR_SECONDS);
  const seasonFloat = ((totalSec % YEAR_SECONDS) / SEASON_DURATION_SECONDS); // [0..4)

  // Cyclic angular distance helper in [0..4)
  const cyclicDist = (a: number, b: number) => {
    const d = Math.abs(a - b) % 4;
    return d > 2 ? 4 - d : d;
  };

  // Smooth overlapping seasonal weights (sum ≈ 1)
  const rawSpring = Math.max(0, 1 - cyclicDist(seasonFloat, 0.5) * 0.95);
  const rawSummer = Math.max(0, 1 - cyclicDist(seasonFloat, 1.5) * 0.95);
  const rawAutumn = Math.max(0, 1 - cyclicDist(seasonFloat, 2.5) * 0.95);
  const rawWinter = Math.max(0, 1 - cyclicDist(seasonFloat, 3.5) * 0.95);
  const wSum = rawSpring + rawSummer + rawAutumn + rawWinter || 1;
  const springWeight = rawSpring / wSum;
  const summerWeight = rawSummer / wSum;
  const autumnWeight = rawAutumn / wSum;
  const winterWeight = rawWinter / wSum;

  let seasonId: SeasonId;
  let seasonLabel: SeasonState['seasonLabel'];
  if (seasonFloat < 1) {
    seasonId = 'spring';
    seasonLabel = 'Primavera';
  } else if (seasonFloat < 2) {
    seasonId = 'summer';
    seasonLabel = 'Verano';
  } else if (seasonFloat < 3) {
    seasonId = 'autumn';
    seasonLabel = 'Otoño';
  } else {
    seasonId = 'winter';
    seasonLabel = 'Invierno';
  }

  // Elliptical orbital distance: perihelion (closest) at mid-summer (seasonFloat=1.5), aphelion at mid-winter (3.5)
  const orbitPhase = ((seasonFloat - 1.5) / 4) * Math.PI * 2;
  const sunDistance = SUN_BASE_DIST * (1 - SUN_ORBIT_ECC * Math.cos(orbitPhase));

  // Summer heat, crystal-clear skies & variable terrain yellowing
  const heatFactor = smoothstep(0.75, 1.45, seasonFloat) * (1 - smoothstep(1.85, 2.45, seasonFloat));
  const clearSkyFactor = smoothstep(0.85, 1.35, seasonFloat) * (1 - smoothstep(1.90, 2.35, seasonFloat));
  const yellowingFactor = smoothstep(1.02, 1.65, seasonFloat) * (1 - smoothstep(2.05, 2.75, seasonFloat));

  // Autumn leaf color shift (slow golden/amber/copper progression)
  const autumnColorFactor = smoothstep(1.78, 2.32, seasonFloat) * (1 - smoothstep(2.95, 3.45, seasonFloat));

  // Gradual bareness: 0 through spring/summer -> slowly climbs 0..1 across autumn -> 1 in winter -> slowly regrows in early spring
  let bareFactor = 0;
  if (seasonFloat >= 1.95 && seasonFloat < 3.0) {
    bareFactor = smoothstep(1.95, 2.98, seasonFloat);
  } else if (seasonFloat >= 3.0 && seasonFloat < 3.72) {
    bareFactor = 1.0;
  } else if (seasonFloat >= 3.72) {
    bareFactor = 1.0 - smoothstep(3.72, 4.0, seasonFloat) * 0.52;
  } else if (seasonFloat < 0.35) {
    bareFactor = 0.48 * (1.0 - smoothstep(0.0, 0.35, seasonFloat));
  }

  // Continuous drifting autumn leaves while trees still hold foliage
  const fallingLeafRate =
    smoothstep(1.90, 2.18, seasonFloat) * (1.0 - smoothstep(2.88, 3.16, seasonFloat));

  // Winter rain & stronger winds (smooth ramp in late autumn -> steady winter -> eases in spring)
  const rainFactor = smoothstep(2.72, 3.22, seasonFloat) * (1.0 - smoothstep(3.76, 4.0, seasonFloat));
  const windFactor = Math.min(
    1,
    0.16 +
      0.34 * smoothstep(1.95, 2.65, seasonFloat) * (1 - smoothstep(2.95, 3.1, seasonFloat)) +
      0.78 * smoothstep(2.68, 3.28, seasonFloat) * (1 - smoothstep(3.78, 4.0, seasonFloat)),
  );

  const useWinterCitrus = seasonFloat >= 2.85 && seasonFloat < 3.92;
  const potatoesActive = seasonFloat < 3.05 || seasonFloat > 3.92;

  return {
    seasonId,
    seasonLabel,
    yearIndex,
    seasonFloat,
    springWeight,
    summerWeight,
    autumnWeight,
    winterWeight,
    sunDistance,
    heatFactor,
    clearSkyFactor,
    yellowingFactor,
    bareFactor,
    autumnColorFactor,
    fallingLeafRate,
    rainFactor,
    windFactor,
    useWinterCitrus,
    potatoesActive,
  };
}

/**
 * Deterministic summer grass-yellowing patch mask keyed by `yearIndex`
 * so EVERY summer yellows DIFFERENT regions of the planet!
 */
export function sampleSummerYellowPatch(
  nx: number,
  ny: number,
  nz: number,
  yearIndex: number,
): number {
  const s1 = yearIndex * 3.17 + 1.1;
  const s2 = yearIndex * 5.43 - 2.3;
  const s3 = yearIndex * 1.91 + 4.7;
  const w1 = Math.sin(nx * 4.8 + s1) * Math.cos(nz * 4.3 - s2);
  const w2 = Math.sin(ny * 6.2 + nx * 3.9 + s3) * 0.6;
  const w3 = Math.cos(nz * 9.5 - nx * 7.4 + s1 * 1.7) * 0.35;
  const raw = (w1 + w2 + w3) * 0.5 + 0.5;
  return smoothstep(0.46, 0.80, raw);
}

/**
 * Shared irregular FBM cloud density function modulated by the active season:
 *  - Summer: dissolves smoothly toward crystal-clear blue skies
 *  - Winter: thickens naturally with cool overcast rain clouds
 */
export function sampleCloudDensityAt(
  worldElapsedSec: number,
  sampleX: number,
  sampleZ: number,
): number {
  const season = getSeasonState(worldElapsedSec);
  const windBoost = 1 + season.windFactor * 0.9;
  const driftX = worldElapsedSec * 0.022 * windBoost + Math.sin(worldElapsedSec * 0.004) * 1.4;
  const driftZ = worldElapsedSec * 0.013 * windBoost + Math.cos(worldElapsedSec * 0.0031) * 1.1;

  // Macro weather front oscillation (sometimes clear, sometimes partly cloudy, sometimes overcast)
  const baseFront =
    0.46 +
    0.26 * Math.sin(worldElapsedSec * 0.014 + 0.8) +
    0.16 * Math.cos(worldElapsedSec * 0.029 - 0.5);
  // Smooth seasonal override: Summer = always clear, Winter = overcast rainy sky
  const weatherFront = Math.max(
    0,
    Math.min(
      1,
      baseFront * (1 - season.clearSkyFactor * 0.96) + season.rainFactor * 0.52,
    ),
  );

  const px = sampleX * 0.009 + driftX;
  const pz = sampleZ * 0.009 + driftZ;

  const n1 = valueNoise2(px * 1.0, pz * 1.0);
  const n2 = valueNoise2(px * 2.15 + 17.3, pz * 2.15 - 9.1);
  const n3 = valueNoise2(px * 4.4 - 5.2, pz * 4.4 + 21.8);
  const fbm = n1 * 0.56 + n2 * 0.3 + n3 * 0.14;

  const raw = (fbm - (0.66 - weatherFront * 0.42)) * 2.45;
  return Math.max(0, Math.min(1, raw));
}

export interface CelestialPositions {
  sunDir: Vec3Tuple;
  sunPos: Vec3Tuple;
  sunDistance: number;
  moonDir: Vec3Tuple;
  moonPos: Vec3Tuple;
  planetOrbitAngle: number;
  planetSpinAngle: number;
  season: SeasonState;
}

/**
 * True physical heliocentric orbital mechanics:
 *  - The planet orbits around the distant physical Sun (1 full year = 4 months).
 *  - The planet spins on its own tilted axis (8-minute day/night cycle).
 *  - The physical Moon orbits the planet gracefully along the night hemisphere!
 * Synchronized identically across every player from the shared server clock.
 */
export function getCelestialPositions(worldElapsedSec: number): CelestialPositions {
  const season = getSeasonState(worldElapsedSec);

  // Heliocentric planet orbital angle around the Sun (0..2π per 4-month year)
  const planetOrbitAngle = (season.seasonFloat / 4) * Math.PI * 2;
  // Direction from planet toward Sun in heliocentric frame
  const helioSunX = -Math.cos(planetOrbitAngle);
  const helioSunZ = -Math.sin(planetOrbitAngle);

  // Planet rotates on its own tilted spin axis -> causes natural day/night cycle!
  const planetSpinAngle = ((worldElapsedSec + INITIAL_TIME_OFFSET_SEC) / DAY_CYCLE_SECONDS) * Math.PI * 2;
  const cosS = Math.cos(planetSpinAngle);
  const sinS = Math.sin(planetSpinAngle);

  // Transform planet->Sun direction into planet-fixed rotating frame around the tilted spin axis (0, cosT, sinT)
  const tiltAngle = 0.28 + 0.08 * Math.sin(planetOrbitAngle); // Subtle seasonal axial tilt!
  const rx = helioSunX * cosS + helioSunZ * sinS;
  const rz = -helioSunX * sinS + helioSunZ * cosS;
  // Roll slightly across tilted ecliptic plane so shadows sweep gently across hills
  const sunDir = normalizeTuple(
    rx,
    rz * Math.cos(tiltAngle),
    rz * Math.sin(tiltAngle),
  );

  const sunPos: Vec3Tuple = {
    x: sunDir.x * season.sunDistance,
    y: sunDir.y * season.sunDistance,
    z: sunDir.z * season.sunDistance,
  };

  // Physical Moon orbits gracefully on the NIGHT hemisphere opposite the Sun
  const moonSwing = Math.sin(worldElapsedSec * 0.0042) * 0.24;
  const moonTilt = Math.cos(worldElapsedSec * 0.0031) * 0.18;
  // Build small tangent perturbation around -sunDir so Moon stays on the night side while visibly orbiting!
  const baseMx = -sunDir.x;
  const baseMy = -sunDir.y;
  const baseMz = -sunDir.z;
  const moonDir = normalizeTuple(
    baseMx + baseMz * moonSwing,
    baseMy + moonTilt * 0.65,
    baseMz - baseMx * moonSwing,
  );
  const moonPos: Vec3Tuple = {
    x: moonDir.x * MOON_ORBIT_DIST,
    y: moonDir.y * MOON_ORBIT_DIST,
    z: moonDir.z * MOON_ORBIT_DIST,
  };

  return {
    sunDir,
    sunPos,
    sunDistance: season.sunDistance,
    moonDir,
    moonPos,
    planetOrbitAngle,
    planetSpinAngle,
    season,
  };
}

/**
 * Convenience helper returning the planet-frame sun direction from planetary orbit + axial spin.
 */
export function getSunDirection(worldElapsedSec: number): Vec3Tuple {
  return getCelestialPositions(worldElapsedSec).sunDir;
}

// ============================================================================
// SECOND PLANET: "SOLIS" — 3× larger than Planeta Gatuno, closer to the Sun,
// completes its orbit 2 months faster (2-month year, 0.5-month seasons!),
// hotter climate, darker earth hills, dry yellowed grass patches & floating dust.
// ============================================================================
export const PLANET2_RADIUS = PLANET_RADIUS * 3; // 420 (exact 3× larger!)
export const PLANET2_CENTER: Vec3Tuple = { x: 1800, y: 980, z: 1350 }; // Visible majestically from Planeta Gatuno's sky & safely clear of Moon orbit (1480)!
export const PLANET2_GRAVITY_ACCEL = GRAVITY_ACCEL * 3; // Exactly 3× Planeta Gatuno's gravity!
export const PLANET2_SHIP_GRAVITY_ACCEL = SHIP_GRAVITY_ACCEL * 3; // Ships also feel 3× gravity inside Solis
export const PLANET2_SHIP_GRAVITY_MAX_ALT = 135;
export const PLANET2_SUN_BASE_DIST = 1750; // Closer to the Sun than Planeta Gatuno (2600)!
export const PLANET2_YEAR_SECONDS = SEASON_DURATION_SECONDS * 2; // 2 months total (2 months faster than 4-month Planeta Gatuno!)
export const PLANET2_DAY_CYCLE_SECONDS = 420; // Slightly brisker warm day/night spin

const SOLIS_UNIQUE_HILLS: ReadonlyArray<{
  dx: number;
  dy: number;
  dz: number;
  height: number;
  radius: number;
  sharpness: number;
  anisoX: number;
  anisoY: number;
  anisoZ: number;
  ridgeFreq: number;
  ridgePhase: number;
}> = [
  // Seven completely unique, asymmetric tall peaks scattered across Solis
  { dx: 0.24, dy: 0.86, dz: -0.45, height: 42.0, radius: 0.23, sharpness: 1.75, anisoX: 1.35, anisoY: 0.92, anisoZ: 0.78, ridgeFreq: 19.0, ridgePhase: 0.4 },
  { dx: -0.78, dy: 0.42, dz: 0.46, height: 36.5, radius: 0.19, sharpness: 2.25, anisoX: 0.80, anisoY: 1.28, anisoZ: 1.15, ridgeFreq: 24.5, ridgePhase: 1.9 },
  { dx: 0.62, dy: -0.18, dz: 0.76, height: 48.0, radius: 0.26, sharpness: 1.55, anisoX: 1.12, anisoY: 1.48, anisoZ: 0.72, ridgeFreq: 15.0, ridgePhase: 2.7 },
  { dx: -0.15, dy: -0.74, dz: 0.66, height: 31.0, radius: 0.16, sharpness: 2.65, anisoX: 1.55, anisoY: 0.84, anisoZ: 1.18, ridgeFreq: 28.0, ridgePhase: 0.9 },
  { dx: 0.88, dy: 0.34, dz: -0.33, height: 27.5, radius: 0.14, sharpness: 1.95, anisoX: 0.74, anisoY: 1.10, anisoZ: 1.42, ridgeFreq: 22.0, ridgePhase: 4.1 },
  { dx: -0.48, dy: 0.56, dz: -0.68, height: 45.0, radius: 0.21, sharpness: 2.05, anisoX: 1.22, anisoY: 0.76, anisoZ: 1.32, ridgeFreq: 17.5, ridgePhase: 3.3 },
  { dx: 0.38, dy: -0.82, dz: -0.42, height: 34.0, radius: 0.18, sharpness: 2.40, anisoX: 0.90, anisoY: 1.36, anisoZ: 0.82, ridgeFreq: 26.0, ridgePhase: 5.0 },
];

export function getPlanet2Elevation(nx: number, ny: number, nz: number): number {
  const len = Math.hypot(nx, ny, nz) || 1;
  const dx = nx / len;
  const dy = ny / len;
  const dz = nz / len;

  const broad =
    Math.sin(dx * 3.8 + dy * 2.1) * Math.cos(dz * 3.4 - dx * 1.9) * 14.5 +
    Math.sin(dz * 7.2 - dy * 4.5) * Math.cos(dx * 6.4 + dz * 2.8) * 6.8 +
    Math.cos(dx * 13.5 + dz * 11.2 - dy * 8.1) * 2.6;
  const ridges =
    Math.pow(Math.abs(Math.sin(dx * 2.9 - dz * 2.6) * Math.cos(dy * 3.1 + dx * 2.2)), 1.5) * 22.0;

  let tallPeaks = 0;
  for (let i = 0; i < SOLIS_UNIQUE_HILLS.length; i++) {
    const h = SOLIS_UNIQUE_HILLS[i];
    const ex = (dx - h.dx) * h.anisoX;
    const ey = (dy - h.dy) * h.anisoY;
    const ez = (dz - h.dz) * h.anisoZ;
    const d2 = ex * ex + ey * ey + ez * ez;
    const r2 = h.radius * h.radius;
    if (d2 < r2 * 2.8) {
      const falloff = Math.exp(-d2 / r2);
      const shaped = Math.pow(falloff, h.sharpness);
      const asymCrag =
        0.86 +
        0.24 * Math.sin(dx * h.ridgeFreq + dz * h.ridgeFreq * 0.7 + h.ridgePhase) *
          Math.cos(dy * h.ridgeFreq * 0.85 - dx * 5.0);
      tallPeaks += h.height * shaped * asymCrag;
    }
  }

  return broad + ridges + tallPeaks - 7.5;
}

export function getPlanet2SurfaceRadius(nx: number, ny: number, nz: number): number {
  return PLANET2_RADIUS + getPlanet2Elevation(nx, ny, nz);
}

/**
 * Deterministic mask [0..1] for dry yellowed grass patches on Solis.
 * In patches where this exceeds ~0.50, floating dust fades to near-zero/none
 * and movement loses its dusty float boost.
 */
export function getPlanet2DryGrassFactor(nx: number, ny: number, nz: number): number {
  const len = Math.hypot(nx, ny, nz) || 1;
  const dx = nx / len;
  const dy = ny / len;
  const dz = nz / len;
  const w1 = Math.sin(dx * 5.2 + 0.7) * Math.cos(dz * 4.6 - 1.2);
  const w2 = Math.sin(dy * 6.8 + dx * 3.4 - 0.5) * 0.55;
  const w3 = Math.cos(dz * 9.8 - dy * 5.9 + dx * 4.1) * 0.35;
  const raw = (w1 + w2 + w3) * 0.45 + 0.5;
  return smoothstep(0.46, 0.78, raw);
}

export function getPlanet2TerrainNormal(nx: number, ny: number, nz: number): Vec3Tuple {
  const n = normalizeTuple(nx, ny, nz);
  const eps = 0.004;
  const ref = Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const t1 = normalizeTuple(
    ref.y * n.z - ref.z * n.y,
    ref.z * n.x - ref.x * n.z,
    ref.x * n.y - ref.y * n.x,
  );
  const t2 = normalizeTuple(
    n.y * t1.z - n.z * t1.y,
    n.z * t1.x - n.x * t1.z,
    n.x * t1.y - n.y * t1.x,
  );
  const rP1 = getPlanet2SurfaceRadius(n.x + t1.x * eps, n.y + t1.y * eps, n.z + t1.z * eps);
  const rM1 = getPlanet2SurfaceRadius(n.x - t1.x * eps, n.y - t1.y * eps, n.z - t1.z * eps);
  const rP2 = getPlanet2SurfaceRadius(n.x + t2.x * eps, n.y + t2.y * eps, n.z + t2.z * eps);
  const rM2 = getPlanet2SurfaceRadius(n.x - t2.x * eps, n.y - t2.y * eps, n.z - t2.z * eps);
  const stepWorld = 2 * eps * PLANET2_RADIUS;
  const d1 = (rP1 - rM1) / stepWorld;
  const d2 = (rP2 - rM2) / stepWorld;
  return normalizeTuple(
    n.x - t1.x * d1 - t2.x * d2,
    n.y - t1.y * d1 - t2.y * d2,
    n.z - t1.z * d1 - t2.z * d2,
  );
}

export function getPlanet2SurfaceTypeAt(nx: number, ny: number, nz: number): SurfaceType {
  const nrm = getPlanet2TerrainNormal(nx, ny, nz);
  const n = normalizeTuple(nx, ny, nz);
  const slopeDot = nrm.x * n.x + nrm.y * n.y + nrm.z * n.z;
  if (slopeDot < 0.89) return 'rock';
  if (getPlanet2DryGrassFactor(nx, ny, nz) > 0.50) return 'grass';
  return 'dirt';
}

export function getPlanet2CelestialPositions(worldElapsedSec: number): {
  sunDir: Vec3Tuple;
  sunPosLocal: Vec3Tuple;
  sunDistance: number;
  moonDir: Vec3Tuple;
  orbitAngle: number;
  spinAngle: number;
} {
  const totalSec = Math.max(0, worldElapsedSec) + INITIAL_SEASON_OFFSET_SEC;
  // Completes full orbit in 2 months (2 months faster than Planeta Gatuno!)
  const orbitAngle = ((totalSec % PLANET2_YEAR_SECONDS) / PLANET2_YEAR_SECONDS) * Math.PI * 2;
  const sunDistance = PLANET2_SUN_BASE_DIST * (1 - 0.08 * Math.cos(orbitAngle));
  const helioSunX = -Math.cos(orbitAngle);
  const helioSunZ = -Math.sin(orbitAngle);

  const spinAngle = ((worldElapsedSec + INITIAL_TIME_OFFSET_SEC) / PLANET2_DAY_CYCLE_SECONDS) * Math.PI * 2;
  const cosS = Math.cos(spinAngle);
  const sinS = Math.sin(spinAngle);
  const tiltAngle = 0.22 + 0.06 * Math.sin(orbitAngle);
  const rx = helioSunX * cosS + helioSunZ * sinS;
  const rz = -helioSunX * sinS + helioSunZ * cosS;
  const sunDir = normalizeTuple(rx, rz * Math.cos(tiltAngle), rz * Math.sin(tiltAngle));
  const sunPosLocal: Vec3Tuple = {
    x: sunDir.x * sunDistance,
    y: sunDir.y * sunDistance,
    z: sunDir.z * sunDistance,
  };
  const moonDir = normalizeTuple(-sunDir.x, -sunDir.y + 0.14, -sunDir.z);
  return { sunDir, sunPosLocal, sunDistance, moonDir, orbitAngle, spinAngle };
}

