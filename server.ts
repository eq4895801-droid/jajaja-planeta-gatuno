import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  CatDNA,
  CatStats,
  CatVoiceDNA,
  ChatMessage,
  ClientToServerMessage,
  DroppedItemState,
  FriendEntry,
  FruitKind,
  FurPattern,
  HouseDoorNetState,
  PlayerNetState,
  SavedPlayerRecord,
  SeesawNetState,
  ServerToClientMessage,
  ShipNetState,
  SwingNetState,
  WorldClockState,
  YarnBallNetState,
} from './src/shared/types.ts';
import {
  DAY_CYCLE_SECONDS,
  INITIAL_TIME_OFFSET_SEC,
  PLANET2_CENTER,
  PLANET2_RADIUS,
  PLANET2_SHIP_GRAVITY_ACCEL,
  PLANET2_SHIP_GRAVITY_MAX_ALT,
  SHIP_GRAVITY_ACCEL,
  SHIP_GRAVITY_MAX_ALT,
  computeCatGrowthScale,
  createRng,
  getPlanet2SurfaceRadius,
  generatePlanetProps,
  getPlanetSurfaceRadius,
  localNorthToDir,
  normalizeTuple,
} from './src/shared/planetMath.ts';
import { generateCatMorphology, pickUniqueGenderedName } from './src/shared/catMorphology.ts';
import {
  SOLIS_HERD_CENTER_DIR,
  UNICORN_MALE_COOLDOWN_MS,
  UNICORN_MAX_HERD,
  UNICORN_POST_BIRTH_COOLDOWN_MS,
  UNICORN_PREGNANCY_MS,
  UNICORN_TWIN_CHANCE,
  breedUnicornDNA,
  createFoundingUnicorns,
  getSolisTangentPoint,
  isUnicornMature,
  type UnicornNetState,
} from './src/shared/unicornGenetics.ts';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'world_state.json');

interface PersistedWorldData {
  worldClock: WorldClockState;
  usedSignatureHashes: string[];
  usedVoicePitchBuckets: number[];
  usedNames: string[];
  nextJoinOrder: number;
  droppedItems: DroppedItemState[];
  treeFruitReadyAt: Record<string, number>;
  potatoReadyAt: Record<string, number>;
  players: Record<string, SavedPlayerRecord>;
  chatHistory: ChatMessage[];
  legacyMorphologyCleared?: boolean;
  unicorns?: UnicornNetState[];
}

function createDefaultStats(): CatStats {
  return {
    energy: 100,
    strength: 10,
    staminaAdaptation: 0,
    solisAdaptation: 0,
    resistance: 0,
    hp: 100,
    fightsCount: 0,
    distanceRunM: 0,
    jumpsCount: 0,
    hillClimbM: 0,
  };
}

function sanitizeStats(raw: unknown, fallback: CatStats): CatStats {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const o = raw as Record<string, unknown>;
  const clampNum = (val: unknown, fb: number, min: number, max: number) =>
    Number.isFinite(val) ? Math.max(min, Math.min(max, Number(val))) : fb;
  const fbSolis = typeof fallback.solisAdaptation === 'number' ? fallback.solisAdaptation : 0;
  const fbRes = typeof fallback.resistance === 'number' ? fallback.resistance : 0;
  const fbHp = typeof fallback.hp === 'number' ? fallback.hp : 100;
  const fbFights = typeof fallback.fightsCount === 'number' ? fallback.fightsCount : 0;
  return {
    energy: Number(clampNum(o.energy, fallback.energy, 0, 100).toFixed(2)),
    strength: Number(clampNum(o.strength, fallback.strength, fallback.strength, 9999).toFixed(2)),
    staminaAdaptation: Number(clampNum(o.staminaAdaptation, fallback.staminaAdaptation, fallback.staminaAdaptation, 100).toFixed(2)),
    solisAdaptation: Number(clampNum(o.solisAdaptation, fbSolis, fbSolis, 100).toFixed(2)),
    resistance: Number(clampNum(o.resistance, fbRes, fbRes, 100).toFixed(2)),
    hp: Number(clampNum(o.hp, fbHp, 0, 100).toFixed(2)),
    fightsCount: Math.floor(clampNum(o.fightsCount, fbFights, fbFights, 1e8)),
    distanceRunM: Number(clampNum(o.distanceRunM, fallback.distanceRunM, fallback.distanceRunM, 1e9).toFixed(1)),
    jumpsCount: Math.floor(clampNum(o.jumpsCount, fallback.jumpsCount, fallback.jumpsCount, 1e8)),
    hillClimbM: Number(clampNum(o.hillClimbM, fallback.hillClimbM, fallback.hillClimbM, 1e9).toFixed(1)),
  };
}

const VALID_FRUITS = new Set<FruitKind>(['cherry', 'peach', 'plum', 'orange', 'lemon']);
const FRUIT_REGROW_MS = 180_000;
const POTATO_REGROW_MS = 150_000;

// Curated realistic & graceful feline palettes inspired by natural wildcats & forest tabbies
const CAT_PALETTES: Array<{
  primary: string;
  secondary: string;
  marking: string;
  innerEar: string;
  nose: string;
  pawPads: string;
}> = [
  // Classic golden-brown forest tabby (matching reference cat!)
  { primary: '#9c7f5e', secondary: '#d8c29e', marking: '#2f2720', innerEar: '#cfb49d', nose: '#a86759', pawPads: '#5c463e' },
  { primary: '#8c7258', secondary: '#cdb594', marking: '#28201b', innerEar: '#c9ad96', nose: '#9f6154', pawPads: '#543f37' },
  { primary: '#b38d62', secondary: '#ead4b0', marking: '#3d2c1e', innerEar: '#dbbea4', nose: '#ba7260', pawPads: '#6e5042' },
  // Cool silver-charcoal lynx tabby
  { primary: '#8a8681', secondary: '#d8d4cc', marking: '#2b2927', innerEar: '#c7b8b2', nose: '#9e6b6a', pawPads: '#574e4e' },
  { primary: '#7a7570', secondary: '#cfc8be', marking: '#252220', innerEar: '#bfaeaa', nose: '#8c5e5d', pawPads: '#4a4343' },
  // Warm ginger / cinnamon wildcat
  { primary: '#c28a5c', secondary: '#efd8be', marking: '#6e3d21', innerEar: '#e3bfa8', nose: '#c27160', pawPads: '#875748' },
  // Soft rosy-sand & taupe natural feline tones
  { primary: '#ab877d', secondary: '#e8d9d2', marking: '#4d3632', innerEar: '#d9bbb2', nose: '#ad6c69', pawPads: '#6e514e' },
  { primary: '#a69682', secondary: '#e6dccb', marking: '#463b30', innerEar: '#d4c1ae', nose: '#a36e61', pawPads: '#635247' },
  // Warm chocolate/seal & dark smoke tabby
  { primary: '#6e5a49', secondary: '#c7b39e', marking: '#241b16', innerEar: '#b59c8c', nose: '#87554b', pawPads: '#453630' },
  { primary: '#969390', secondary: '#e3e0da', marking: '#3a3735', innerEar: '#cfc2c0', nose: '#996e72', pawPads: '#5e5658' },
];

const EYE_COLORS = [
  '#e6a825', // sunlit gold
  '#56a868', // emerald forest green
  '#d98b1e', // rich copper amber
  '#63a6d4', // luminous ice blue
  '#9eb84c', // olive chartreuse green
  '#52a8a4', // aqua sea teal
  '#cc7626', // deep burnt copper
  '#96b274', // soft sage green
  '#ecc044', // radiant champagne gold
  '#7e95c7', // misty sapphire blue
  '#b99242', // warm hazel bronze
  '#e0a25a', // soft honey topaz
  '#5eb58c', // jade green
  '#d4b838', // sunlit yellow-gold
];

const FUR_PATTERNS: FurPattern[] = [
  'tabby',
  'tabby',
  'tabby',
  'dappled',
  'siamese',
  'bicolor',
  'calico',
  'tuxedo',
  'solid',
];

const CONTOUR_SHAPES: Array<CatVoiceDNA['contourShape']> = [
  'arch',
  'rise',
  'dipRise',
  'gentle',
];

function lerp(min: number, max: number, t: number): number {
  return min + (max - min) * t;
}

function hexShift(hex: string, rng: () => number, amount = 14): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.min(255, parseInt(clean.slice(0, 2), 16) + Math.round((rng() - 0.5) * amount * 2)));
  const g = Math.max(0, Math.min(255, parseInt(clean.slice(2, 4), 16) + Math.round((rng() - 0.5) * amount * 2)));
  const b = Math.max(0, Math.min(255, parseInt(clean.slice(4, 6), 16) + Math.round((rng() - 0.5) * amount * 2)));
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function loadWorldData(): PersistedWorldData {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as Partial<PersistedWorldData>;
      if (parsed && parsed.players && parsed.worldClock) {
        const players = parsed.players;
        const playerList = Object.values(players).sort((a, b) => (a.dna?.bornAt || 0) - (b.dna?.bornAt || 0));
        let maxOrder = 0;
        for (const rec of playerList) {
          if (typeof rec.dna?.joinOrder === 'number' && rec.dna.joinOrder > maxOrder) {
            maxOrder = rec.dna.joinOrder;
          }
        }
        // Backfill legacy existing cats deterministically by bornAt; existing cats remain full adults while aging live
        let assignOrder = maxOrder;
        for (const rec of playerList) {
          if (typeof rec.dna.joinOrder !== 'number') {
            assignOrder += 1;
            rec.dna.joinOrder = assignOrder;
            rec.dna.isBabyStart = false;
          } else if (rec.dna.isBabyStart === undefined) {
            rec.dna.isBabyStart = false;
          }
          if (!Array.isArray(rec.friends)) rec.friends = [];
          if (!rec.stats) rec.stats = createDefaultStats();
          if (typeof rec.stats.resistance !== 'number') rec.stats.resistance = 0;
          if (typeof rec.stats.hp !== 'number') rec.stats.hp = 100;
          if (typeof rec.stats.fightsCount !== 'number') rec.stats.fightsCount = 0;
          if (rec.heldItem === undefined) rec.heldItem = null;
        }
        // One-time restore: clear morphology from previously existing cats so they look 100% as before;
        // only future cats created after this migration receive dna.morphology.
        const needsLegacyMorphRestore = !parsed.legacyMorphologyCleared;
        if (needsLegacyMorphRestore) {
          for (const rec of playerList) {
            if (rec.dna && 'morphology' in rec.dna) {
              delete rec.dna.morphology;
            }
          }
        }
        return {
          worldClock: parsed.worldClock,
          usedSignatureHashes: Array.isArray(parsed.usedSignatureHashes) ? parsed.usedSignatureHashes : [],
          usedVoicePitchBuckets: Array.isArray(parsed.usedVoicePitchBuckets) ? parsed.usedVoicePitchBuckets : [],
          usedNames: Array.isArray(parsed.usedNames) ? parsed.usedNames : [],
          nextJoinOrder: Math.max(
            typeof parsed.nextJoinOrder === 'number' ? parsed.nextJoinOrder : 1,
            assignOrder + 1,
          ),
          droppedItems: Array.isArray(parsed.droppedItems) ? parsed.droppedItems : [],
          treeFruitReadyAt: parsed.treeFruitReadyAt && typeof parsed.treeFruitReadyAt === 'object' ? parsed.treeFruitReadyAt : {},
          potatoReadyAt: parsed.potatoReadyAt && typeof parsed.potatoReadyAt === 'object' ? parsed.potatoReadyAt : {},
          players,
          chatHistory: Array.isArray(parsed.chatHistory) ? parsed.chatHistory.slice(-60) : [],
          legacyMorphologyCleared: true,
          unicorns: (() => {
            const loaded = Array.isArray(parsed.unicorns) && parsed.unicorns.length >= 6
              ? (parsed.unicorns as UnicornNetState[])
              : createFoundingUnicorns(Date.now());
            const founderStyles: Record<string, UnicornNetState['dna']['coatTextureStyle']> = {
              uni_founder_m1: 'silk_satin',
              uni_founder_m2: 'velvet_short',
              uni_founder_m3: 'coarse_wild',
              uni_founder_f1: 'pearled_fine',
              uni_founder_f2: 'frost_gloss',
              uni_founder_f3: 'wavy_plush',
            };
            const allStyles: Array<NonNullable<UnicornNetState['dna']['coatTextureStyle']>> = [
              'velvet_short', 'silk_satin', 'coarse_wild', 'wavy_plush', 'frost_gloss', 'pearled_fine',
            ];
            for (const u of loaded) {
              if (!u.dna.coatTextureStyle) {
                u.dna.coatTextureStyle = founderStyles[u.id] || allStyles[Math.abs(u.dna.seed) % allStyles.length];
              }
              u.riderId = null;
            }
            return loaded;
          })(),
        };
      }
    }
  } catch (err) {
    console.error('Could not load saved world state, starting fresh:', err);
  }
  return {
    worldClock: {
      serverStartEpochMs: Date.now(),
      dayCycleSeconds: DAY_CYCLE_SECONDS,
      initialTimeOffsetSec: INITIAL_TIME_OFFSET_SEC,
    },
    usedSignatureHashes: [],
    usedVoicePitchBuckets: [],
    usedNames: [],
    nextJoinOrder: 1,
    droppedItems: [],
    treeFruitReadyAt: {},
    potatoReadyAt: {},
    players: {},
    chatHistory: [],
    legacyMorphologyCleared: true,
    unicorns: createFoundingUnicorns(Date.now()),
  };
}

const worldData: PersistedWorldData = loadWorldData();
const usedHashes = new Set<string>(worldData.usedSignatureHashes);
const usedVoiceBuckets = new Set<number>(worldData.usedVoicePitchBuckets);
const usedNames = new Set<string>(worldData.usedNames);

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function flushSaveNow(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    worldData.usedSignatureHashes = Array.from(usedHashes);
    worldData.usedVoicePitchBuckets = Array.from(usedVoiceBuckets);
    worldData.usedNames = Array.from(usedNames);
    worldData.chatHistory = worldData.chatHistory.slice(-60);
    const tmpFile = STATE_FILE + '.tmp';
    fs.writeFileSync(tmpFile, JSON.stringify(worldData));
    fs.renameSync(tmpFile, STATE_FILE);
  } catch (err) {
    console.error('Failed to persist world state:', err);
  }
}

flushSaveNow();

function scheduleSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushSaveNow();
  }, 1200);
}

/**
 * Generates a 100% unique, stylized, harmonious permanent CatDNA.
 * Never duplicated across any player on the server!
 */
function generateUniqueCatDNA(playerId: string): CatDNA {
  let attempt = 0;
  while (attempt < 500) {
    attempt++;
    const seedBytes = crypto.createHash('sha256').update(`${playerId}:${Date.now()}:${attempt}:${Math.random()}`).digest();
    const seed = seedBytes.readUInt32LE(0);
    const rng = createRng(seed);

    // Pick a unique voice pitch in 2 Hz buckets between 245 Hz (deep cozy alto) and 655 Hz (sweet bright soprano)
    let basePitchHz = 245 + rng() * 410;
    let bucket = Math.round(basePitchHz * 2); // 0.5 Hz fine resolution!
    for (let tries = 0; tries < 200 && usedVoiceBuckets.has(bucket); tries++) {
      basePitchHz = 245 + rng() * 410;
      bucket = Math.round(basePitchHz * 2);
    }

    const paletteBase = CAT_PALETTES[Math.floor(rng() * CAT_PALETTES.length)];
    const pattern = FUR_PATTERNS[Math.floor(rng() * FUR_PATTERNS.length)];
    const eyeBase = EYE_COLORS[Math.floor(rng() * EYE_COLORS.length)];

    const proportions = {
      scale: Number(lerp(0.93, 1.11, rng()).toFixed(3)),
      build: Number(lerp(0.78, 0.94, rng()).toFixed(3)),        // Always sleek & stylized, NEVER chunky/thick
      torsoLength: Number(lerp(1.04, 1.24, rng()).toFixed(3)),  // Graceful feline frame
      legLength: Number(lerp(1.02, 1.24, rng()).toFixed(3)),    // Poised agile legs
      tailLength: Number(lerp(1.12, 1.48, rng()).toFixed(3)),   // Always flowing expressive tail
      tailThickness: Number(lerp(0.72, 1.06, rng()).toFixed(3)),// Sleek whip to soft plume, never bulky
      neckLength: Number(lerp(1.30, 1.62, rng()).toFixed(3)),   // Always clearly visible graceful neck
      headScale: Number(lerp(0.90, 1.05, rng()).toFixed(3)),    // Refined stylized head
      earScale: Number(lerp(1.04, 1.28, rng()).toFixed(3)),     // Graceful alert ears
      earSpread: Number(lerp(0.90, 1.12, rng()).toFixed(3)),
      muzzleWidth: Number(lerp(0.86, 1.06, rng()).toFixed(3)),
    };

    const patternSeed = Math.floor(rng() * 999999);
    const morphology = generateCatMorphology(patternSeed + seed);

    const colors = {
      primary: hexShift(paletteBase.primary, rng, 15),
      secondary: hexShift(paletteBase.secondary, rng, 8),
      marking: hexShift(paletteBase.marking, rng, 16),
      eyes: hexShift(eyeBase, rng, 18),
      innerEar: hexShift(paletteBase.innerEar, rng, 10),
      nose: hexShift(paletteBase.nose, rng, 10),
      pawPads: hexShift(paletteBase.pawPads, rng, 10),
    };

    const voice: CatVoiceDNA = {
      basePitchHz: Number(basePitchHz.toFixed(2)),
      peakRatio: Number(lerp(1.24, 1.56, rng()).toFixed(3)),
      endRatio: Number(lerp(0.76, 1.02, rng()).toFixed(3)),
      durationSec: Number(lerp(0.36, 0.64, rng()).toFixed(3)),
      vibratoHz: Number(lerp(4.2, 7.2, rng()).toFixed(2)),
      vibratoDepth: Number(lerp(0.008, 0.024, rng()).toFixed(4)),
      formantFreqHz: Number(lerp(1150, 2250, rng()).toFixed(1)),
      formantQ: Number(lerp(2.4, 4.8, rng()).toFixed(2)),
      breathiness: Number(lerp(0.04, 0.12, rng()).toFixed(3)),
      contourShape: CONTOUR_SHAPES[Math.floor(rng() * CONTOUR_SHAPES.length)],
    };

    const animation = {
      blinkIntervalSec: Number(lerp(2.4, 5.6, rng()).toFixed(2)),
      blinkDurationSec: Number(lerp(0.11, 0.23, rng()).toFixed(3)),
      doubleBlinkChance: Number(lerp(0.14, 0.45, rng()).toFixed(2)),
      earTwitchInterval: Number(lerp(1.9, 4.8, rng()).toFixed(2)),
      earAsymmetry: Number(lerp(-0.13, 0.13, rng()).toFixed(3)),
      earRestTilt: Number(lerp(-0.08, 0.13, rng()).toFixed(3)),
      tailSwaySpeed: Number(lerp(1.45, 3.45, rng()).toFixed(2)),
      tailSwayAmp: Number(lerp(0.19, 0.40, rng()).toFixed(3)),
      tailCurl: Number(lerp(0.18, 0.66, rng()).toFixed(3)),
      tailPhaseOffset: Number((rng() * Math.PI * 2).toFixed(3)),
      breathingRate: Number(lerp(1.25, 2.35, rng()).toFixed(2)),
      headTiltHabit: Number(lerp(-0.08, 0.08, rng()).toFixed(3)),
      gaitBounceFactor: Number(lerp(0.88, 1.18, rng()).toFixed(3)),
    };

    const signatureHash = crypto
      .createHash('sha256')
      .update(JSON.stringify({ pattern, proportions, morphology, colors, voice, animation }))
      .digest('hex')
      .slice(0, 16);

    if (usedHashes.has(signatureHash)) continue;

    // Pick a unique, invented temporary name (replaced with gendered unique name once on first gender selection)
    const name = pickUniqueGenderedName('female', usedNames, seed);

    usedHashes.add(signatureHash);
    usedVoiceBuckets.add(bucket);
    usedNames.add(name);

    const joinOrder = worldData.nextJoinOrder++;
    const isBabyStart = joinOrder > 6;

    return {
      signatureHash,
      seed,
      name,
      pattern,
      patternSeed,
      proportions,
      morphology,
      colors,
      voice,
      animation,
      gender: 'female',
      genderSelected: false,
      joinOrder,
      isBabyStart,
      bornAt: Date.now(),
    };
  }

  throw new Error('Could not generate unique cat DNA');
}

function getDefaultSpawnForIndex(index: number): { x: number; y: number; z: number } {
  // If another cat is already online, spawn newcomer close by so everyone sees each other immediately!
  const onlineList = Array.from(activePlayers.values());
  if (onlineList.length > 0) {
    const anchor = onlineList[index % onlineList.length];
    const up = normalizeTuple(anchor.pos.x, anchor.pos.y, anchor.pos.z);
    // Build orthonormal tangent basis around anchor
    const ref = Math.abs(up.y) < 0.85 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const tx = up.y * ref.z - up.z * ref.y;
    const ty = up.z * ref.x - up.x * ref.z;
    const tz = up.x * ref.y - up.y * ref.x;
    const t = normalizeTuple(tx, ty, tz);
    const bx = up.y * t.z - up.z * t.y;
    const by = up.z * t.x - up.x * t.z;
    const bz = up.x * t.y - up.y * t.x;
    const ang = (index * 2.39996) % (Math.PI * 2);
    const dist = 3.6 + (index % 3) * 1.4;
    const nx = up.x + (t.x * Math.cos(ang) + bx * Math.sin(ang)) * (dist / 140);
    const ny = up.y + (t.y * Math.cos(ang) + by * Math.sin(ang)) * (dist / 140);
    const nz = up.z + (t.z * Math.cos(ang) + bz * Math.sin(ang)) * (dist / 140);
    const dir = normalizeTuple(nx, ny, nz);
    const r = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
    return { x: dir.x * r, y: dir.y * r, z: dir.z * r };
  }

  const angle = (index * 1.6180339) * Math.PI * 2;
  const dist = Math.min(8, (index % 5) * 2.1);
  const dir = localNorthToDir(Math.cos(angle) * dist, Math.sin(angle) * dist);
  const r = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
  return { x: dir.x * r, y: dir.y * r, z: dir.z * r };
}

// Initialize authoritative yarn balls matching planet generator
const planetProps = generatePlanetProps();
const yarnBalls: Map<number, YarnBallNetState> = new Map();
for (const sp of planetProps.yarnSpawns) {
  const r = getPlanetSurfaceRadius(sp.dir.x, sp.dir.y, sp.dir.z) + sp.radius;
  yarnBalls.set(sp.id, {
    id: sp.id,
    radius: sp.radius,
    color: sp.color,
    pos: { x: sp.dir.x * r, y: sp.dir.y * r, z: sp.dir.z * r },
    vel: { x: 0, y: 0, z: 0 },
    quat: { x: 0, y: 0, z: 0, w: 1 },
  });
}

// Initialize authoritative seesaws (3 seats/side) & 3-tier swings (3 levels x 3 swings = 9 seats)
const seesaws = new Map<number, SeesawNetState>();
for (const ss of planetProps.seesaws) {
  seesaws.set(ss.id, {
    id: ss.id,
    seatsA: [null, null, null],
    seatsB: [null, null, null],
    angle: 0,
    angularVel: 0,
    rockPhase: 0,
  });
}
const swings = new Map<number, SwingNetState>();
for (const sw of planetProps.swings) {
  swings.set(sw.id, {
    id: sw.id,
    seats: [null, null, null, null, null, null, null, null, null],
    angles: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    angVels: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  });
}

const SEESAW_MAX_ANGLE = 0.275; // ~15.8° touches rubber bumpers cleanly
const SWING_G_OVER_L = 12.2;    // Natural lively pendulum (short fast start, real high hang-time!)
const SWING_TARGET_ANGLE = 1.38; // ~79° natural max arc reached progressively via pumping
const SWING_MAX_ANGLE = 1.44;    // ~82.5° soft safety ceiling (never hit during normal pumping)
const SWING_MAX_VEL = 5.10;
const SWING_LINEAR_DRAG = 0.085;
const SWING_QUAD_DRAG = 0.042;
const SWING_MAX_ENERGY = SWING_G_OVER_L * (1 - Math.cos(SWING_TARGET_ANGLE));

// Initialize 10 authoritative open-top dark-pink hover-ships (6 passengers + 1 driver each)
function buildBasisQuat(up: { x: number; y: number; z: number }, yaw: number): { x: number; y: number; z: number; w: number } {
  const ref = Math.abs(up.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 0, y: 0, z: 1 };
  // east = cross(ref, up)
  let ex = ref.y * up.z - ref.z * up.y;
  let ey = ref.z * up.x - ref.x * up.z;
  let ez = ref.x * up.y - ref.y * up.x;
  const el = Math.hypot(ex, ey, ez) || 1;
  ex /= el; ey /= el; ez /= el;
  // north = cross(up, east)
  const nx = up.y * ez - up.z * ey;
  const ny = up.z * ex - up.x * ez;
  const nz = up.x * ey - up.y * ex;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  // forward (+Z)
  const fx = nx * cy + ex * sy;
  const fy = ny * cy + ey * sy;
  const fz = nz * cy + ez * sy;
  // right (+X) = cross(up, forward)
  const rx = up.y * fz - up.z * fy;
  const ry = up.z * fx - up.x * fz;
  const rz = up.x * fy - up.y * fx;
  // Convert orthonormal columns [right, up, fwd] to quaternion
  const m00 = rx, m01 = up.x, m02 = fx;
  const m10 = ry, m11 = up.y, m12 = fy;
  const m20 = rz, m21 = up.z, m22 = fz;
  const trace = m00 + m11 + m22;
  let qx = 0, qy = 0, qz = 0, qw = 1;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    qw = 0.25 / s;
    qx = (m21 - m12) * s;
    qy = (m02 - m20) * s;
    qz = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m00 - m11 - m22);
    qw = (m21 - m12) / s;
    qx = 0.25 * s;
    qy = (m01 + m10) / s;
    qz = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m00 - m22);
    qw = (m02 - m20) / s;
    qx = (m01 + m10) / s;
    qy = 0.25 * s;
    qz = (m12 + m21) / s;
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m00 - m11);
    qw = (m10 - m01) / s;
    qx = (m02 + m20) / s;
    qy = (m12 + m21) / s;
    qz = 0.25 * s;
  }
  const ql = Math.hypot(qx, qy, qz, qw) || 1;
  return { x: qx / ql, y: qy / ql, z: qz / ql, w: qw / ql };
}

const ships = new Map<number, ShipNetState>();
for (const sp of planetProps.ships) {
  const r = getPlanetSurfaceRadius(sp.dir.x, sp.dir.y, sp.dir.z);
  ships.set(sp.id, {
    id: sp.id,
    pos: { x: sp.dir.x * r, y: sp.dir.y * r, z: sp.dir.z * r },
    quat: buildBasisQuat(sp.dir, sp.yaw),
    vel: { x: 0, y: 0, z: 0 },
    seats: [null, null, null, null, null, null, null],
    thrustUp: false,
    thrustDown: false,
    isInSpace: false,
  });
}

// Persistent house doors, latches & STRICTLY EXCLUSIVE single key ownership per house
const houses = new Map<number, HouseDoorNetState>();
for (const h of planetProps.houses) {
  houses.set(h.id, {
    houseId: h.id,
    frontOpen: false,
    frontLocked: false,
    roomLeftOpen: false,
    roomRightOpen: false,
    keyOwnerId: null,
  });
}
// Recover single exclusive owner per house from saved players (resolve any legacy duplicates by most recent lastSeen)
let dedupedKeys = false;
const sortedSavedPlayers = Object.values(worldData.players).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
for (const rec of sortedSavedPlayers) {
  if (!Array.isArray(rec.houseKeys) || rec.houseKeys.length === 0) continue;
  const kept: number[] = [];
  for (const hId of rec.houseKeys) {
    const hs = houses.get(hId);
    if (!hs) continue;
    if (!hs.keyOwnerId) {
      hs.keyOwnerId = rec.playerId;
      kept.push(hId);
    } else if (hs.keyOwnerId === rec.playerId) {
      if (!kept.includes(hId)) kept.push(hId);
    } else {
      dedupedKeys = true;
    }
  }
  if (kept.length !== rec.houseKeys.length) {
    rec.houseKeys = kept;
    dedupedKeys = true;
  }
}
if (dedupedKeys) scheduleSave();

function removePlayerFromShips(playerId: string): void {
  for (const sh of ships.values()) {
    let changed = false;
    for (let i = 0; i < 7; i++) {
      if (sh.seats[i] === playerId) {
        sh.seats[i] = null;
        if (i === 6) {
          sh.thrustUp = false;
          sh.thrustDown = false;
        }
        changed = true;
      }
    }
    if (changed) {
      broadcast({ type: 'ship:updated', ship: sh });
    }
  }
}

function removePlayerFromPlayground(playerId: string): void {
  for (const ss of seesaws.values()) {
    let changed = false;
    for (let i = 0; i < 3; i++) {
      if (ss.seatsA[i] === playerId) {
        ss.seatsA[i] = null;
        changed = true;
      }
      if (ss.seatsB[i] === playerId) {
        ss.seatsB[i] = null;
        changed = true;
      }
    }
    if (changed) {
      broadcast({ type: 'playground:seesaw_updated', seesaw: ss });
    }
  }
  for (const sw of swings.values()) {
    let changed = false;
    for (let i = 0; i < 9; i++) {
      if (sw.seats[i] === playerId) {
        sw.seats[i] = null;
        changed = true;
      }
    }
    if (changed) {
      broadcast({ type: 'playground:swing_updated', swing: sw });
    }
  }
  removePlayerFromShips(playerId);
  removePlayerFromUnicorns(playerId);
}

function removePlayerFromUnicorns(playerId: string): void {
  const herd = worldData.unicorns;
  if (!herd) return;
  let changed = false;
  for (const u of herd) {
    if (u.riderId === playerId) {
      u.riderId = null;
      u.speed = 0;
      u.behavior = 'idle';
      u.behaviorTimer = 3.5;
      changed = true;
    }
  }
  if (changed) {
    broadcast({ type: 'unicorn:sync', unicorns: herd });
  }
}

// Active WebSocket connections in the SINGLE global multiplayer server
interface ClientSession {
  ws: WebSocket;
  playerId: string;
  isAlive: boolean;
}

const activeSessions = new Map<string, ClientSession>();
const activePlayers = new Map<string, PlayerNetState>();
const lastScratchAtMs = new Map<string, number>();
const faintUntilMs = new Map<string, number>();

function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(msg: ServerToClientMessage, excludePlayerId?: string): void {
  const payload = JSON.stringify(msg);
  for (const [pid, session] of activeSessions) {
    if (excludePlayerId && pid === excludePlayerId) continue;
    if (session.ws.readyState === WebSocket.OPEN) {
      session.ws.send(payload);
    }
  }
}

function sanitizeText(raw: string, maxLen: number): string {
  return String(raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeCatName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18);
}

function syncFriendEntries(friends: FriendEntry[]): FriendEntry[] {
  return friends.map((f) => {
    const target = worldData.players[f.playerId];
    if (!target) return f;
    return {
      ...f,
      name: target.dna.name,
      primaryColor: target.dna.colors.primary,
    };
  });
}

function isValidVec3(v: unknown): v is { x: number; y: number; z: number } {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z);
}

function isValidQuat(q: unknown): q is { x: number; y: number; z: number; w: number } {
  if (!q || typeof q !== 'object') return false;
  const o = q as Record<string, unknown>;
  return Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z) && Number.isFinite(o.w);
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  // Health & basic room count endpoint
  app.get('/api/status', (_req, res) => {
    res.json({
      online: activePlayers.size,
      totalRegisteredCats: Object.keys(worldData.players).length,
      serverTimeMs: Date.now(),
    });
  });

  // Auto-save beacon endpoint called on tab hide/close so player position, strength & friends are never lost
  app.post('/api/save', (req, res) => {
    const body = req.body as {
      playerId?: string;
      pos?: { x: number; y: number; z: number };
      quat?: { x: number; y: number; z: number; w: number };
      stats?: CatStats;
      friends?: FriendEntry[];
    };
    const pid = typeof body?.playerId === 'string' ? body.playerId.trim().slice(0, 80) : '';
    if (!pid || !worldData.players[pid]) {
      res.status(400).json({ ok: false });
      return;
    }
    const rec = worldData.players[pid];
    if (isValidVec3(body.pos)) {
      rec.position = body.pos;
    }
    if (isValidQuat(body.quat)) {
      rec.quaternion = body.quat;
    }
    if (body.stats && typeof body.stats === 'object') {
      rec.stats = sanitizeStats(body.stats, rec.stats || createDefaultStats());
    }
    if (Array.isArray(body.friends)) {
      if (!Array.isArray(rec.friends)) rec.friends = [];
      for (const f of body.friends) {
        if (!f || typeof f.playerId !== 'string' || f.playerId === pid || f.playerId.length < 6) continue;
        if (!rec.friends.some((ex) => ex.playerId === f.playerId)) {
          rec.friends.push({
            playerId: String(f.playerId).slice(0, 80),
            name: sanitizeCatName(f.name) || 'Gato',
            primaryColor: typeof f.primaryColor === 'string' ? f.primaryColor.slice(0, 16) : '#c99870',
            addedAt: Number.isFinite(f.addedAt) ? Number(f.addedAt) : Date.now(),
          });
        }
      }
    }
    rec.lastSeen = Date.now();
    flushSaveNow();
    res.json({ ok: true, savedAt: rec.lastSeen });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    let joinedPlayerId: string | null = null;
    ws.on('error', () => {
      // Prevent unhandled proxy/socket errors from crashing the single server
    });
    ws.on('pong', () => {
      if (joinedPlayerId) {
        const cur = activeSessions.get(joinedPlayerId);
        if (cur && cur.ws === ws) cur.isAlive = true;
      }
    });

    ws.on('message', (rawBuf) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(rawBuf.toString()) as ClientToServerMessage;
      } catch {
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'auth:join') {
        const cleanId =
          typeof msg.playerId === 'string' && msg.playerId.trim().length >= 6
            ? msg.playerId.trim().slice(0, 80)
            : 'cat_' + crypto.randomUUID();

        // Close stale duplicate socket with code 4001 so same-browser tabs never enter a kick loop
        const existingSession = activeSessions.get(cleanId);
        if (existingSession && existingSession.ws !== ws) {
          try {
            existingSession.ws.close(4001, 'Reconnected elsewhere');
          } catch {
            // ignore
          }
        }

        joinedPlayerId = cleanId;
        activeSessions.set(cleanId, { ws, playerId: cleanId, isAlive: true });

        let record = worldData.players[cleanId];
        if (!record) {
          const spawnPos = getDefaultSpawnForIndex(Object.keys(worldData.players).length);
          record = {
            playerId: cleanId,
            dna: generateUniqueCatDNA(cleanId),
            position: spawnPos,
            quaternion: { x: 0, y: 0, z: 0, w: 1 },
            friends: [],
            stats: createDefaultStats(),
            heldItem: null,
            lastSeen: Date.now(),
          };
          worldData.players[cleanId] = record;
          flushSaveNow();
        } else {
          // Ensure position is above terrain on whichever planet the player saved on
          const p2Dx = record.position.x - PLANET2_CENTER.x;
          const p2Dy = record.position.y - PLANET2_CENTER.y;
          const p2Dz = record.position.z - PLANET2_CENTER.z;
          const distP2 = Math.hypot(p2Dx, p2Dy, p2Dz);
          if (Number.isFinite(distP2) && distP2 < PLANET2_RADIUS + 200) {
            const p2Norm = normalizeTuple(p2Dx, p2Dy, p2Dz);
            const p2MinR = getPlanet2SurfaceRadius(p2Norm.x, p2Norm.y, p2Norm.z);
            if (distP2 < p2MinR - 1 || distP2 > p2MinR + 120) {
              record.position = {
                x: PLANET2_CENTER.x + p2Norm.x * p2MinR,
                y: PLANET2_CENTER.y + p2Norm.y * p2MinR,
                z: PLANET2_CENTER.z + p2Norm.z * p2MinR,
              };
            }
          } else {
            const norm = normalizeTuple(record.position.x, record.position.y, record.position.z);
            const minR = getPlanetSurfaceRadius(norm.x, norm.y, norm.z);
            const curR = Math.hypot(record.position.x, record.position.y, record.position.z);
            if (!Number.isFinite(curR) || curR < minR - 1 || curR > minR + 40) {
              record.position = { x: norm.x * minR, y: norm.y * minR, z: norm.z * minR };
            }
          }
          // Default legacy saved cats to female (current cat shape) while allowing one-time choice
          if (!record.dna.gender) record.dna.gender = 'female';
          if (record.dna.genderSelected === undefined) record.dna.genderSelected = false;
          if (!Array.isArray(record.friends)) record.friends = [];
          if (!record.stats) {
            record.stats = createDefaultStats();
          }
          if (typeof record.stats.resistance !== 'number') record.stats.resistance = 0;
          if (typeof record.stats.hp !== 'number') record.stats.hp = 100;
          if (typeof record.stats.fightsCount !== 'number') record.stats.fightsCount = 0;
          if (record.heldItem === undefined) record.heldItem = null;
          record.lastSeen = Date.now();
          scheduleSave();
        }

        const nowWelcome = Date.now();
        const fruitCooldowns: Record<string, number> = {};
        for (const [tid, readyAt] of Object.entries(worldData.treeFruitReadyAt)) {
          if (readyAt > nowWelcome) fruitCooldowns[tid] = readyAt;
        }
        const potatoCooldowns: Record<string, number> = {};
        for (const [pidKey, readyAt] of Object.entries(worldData.potatoReadyAt)) {
          if (readyAt > nowWelcome) potatoCooldowns[pidKey] = readyAt;
        }

        const netState: PlayerNetState = {
          playerId: cleanId,
          dna: record.dna,
          pos: record.position,
          quat: record.quaternion,
          vel: { x: 0, y: 0, z: 0 },
          speed: 0,
          isGrounded: true,
          isRunning: false,
          isRagdoll: false,
          emote: null,
          emoteTimeLeft: 0,
          surface: 'dirt',
          heldItem: record.heldItem ?? null,
          stats: record.stats,
          lastUpdated: nowWelcome,
        };
        activePlayers.set(cleanId, netState);

        record.friends = syncFriendEntries(record.friends);
        // Send full snapshot to newly connected client
        sendJson(ws, {
          type: 'world:welcome',
          self: record,
          players: Array.from(activePlayers.values()),
          yarnBalls: Array.from(yarnBalls.values()),
          droppedItems: worldData.droppedItems,
          fruitCooldowns,
          potatoCooldowns,
          chatHistory: worldData.chatHistory.slice(-45),
          worldClock: worldData.worldClock,
          serverTimeMs: nowWelcome,
          seesaws: Array.from(seesaws.values()),
          swings: Array.from(swings.values()),
          ships: Array.from(ships.values()),
          houses: Array.from(houses.values()),
          unicorns: worldData.unicorns || [],
        });

        // Notify everyone else immediately & broadcast reconciled roster so nobody is ever missed
        broadcast({ type: 'player:joined', player: netState }, cleanId);
        broadcast({ type: 'player:roster', players: Array.from(activePlayers.values()) });
        return;
      }

      if (!joinedPlayerId) return;
      const player = activePlayers.get(joinedPlayerId);
      const saved = worldData.players[joinedPlayerId];
      if (!player || !saved) return;

      if (msg.type === 'player:move') {
        if (!isValidVec3(msg.pos) || !isValidQuat(msg.quat) || !isValidVec3(msg.vel)) return;
        const now = Date.now();
        player.pos = msg.pos;
        player.quat = msg.quat;
        player.vel = msg.vel;
        player.speed = Number.isFinite(msg.speed) ? Math.max(0, Math.min(35, msg.speed)) : 0;
        player.isGrounded = Boolean(msg.isGrounded);
        player.isRunning = Boolean(msg.isRunning);
        player.isRagdoll = Boolean(msg.isRagdoll);
        player.isClimbingTree = Boolean(msg.isClimbingTree);
        player.isFainted = Boolean(msg.isFainted) || (faintUntilMs.get(joinedPlayerId) || 0) > now;
        player.isSitting = Boolean(msg.isSitting);
        player.isSliding = Boolean(msg.isSliding);
        player.emote = msg.emote;
        player.emoteTimeLeft = Number.isFinite(msg.emoteTimeLeft) ? Math.max(0, msg.emoteTimeLeft) : 0;
        player.surface = msg.surface;
        player.lastUpdated = now;

        // Auto-save position & orientation continuously (debounced to disk)
        saved.position = msg.pos;
        saved.quaternion = msg.quat;
        saved.lastSeen = now;
        scheduleSave();

        broadcast(
          {
            type: 'player:moved',
            player: {
              playerId: joinedPlayerId,
              pos: player.pos,
              quat: player.quat,
              vel: player.vel,
              speed: player.speed,
              isGrounded: player.isGrounded,
              isRunning: player.isRunning,
              isRagdoll: player.isRagdoll,
              isClimbingTree: player.isClimbingTree,
              isFainted: player.isFainted,
              isSitting: player.isSitting,
              isSliding: player.isSliding,
              emote: player.emote,
              emoteTimeLeft: player.emoteTimeLeft,
              surface: player.surface,
              lastUpdated: now,
            },
          },
          joinedPlayerId,
        );
      } else if (msg.type === 'player:request_roster') {
        sendJson(ws, {
          type: 'player:roster',
          players: Array.from(activePlayers.values()),
        });
      } else if (msg.type === 'combat:scratch') {
        const now = Date.now();
        if ((faintUntilMs.get(joinedPlayerId) || 0) > now) return;
        const lastSwing = lastScratchAtMs.get(joinedPlayerId) || 0;
        if (now - lastSwing < 500) return;
        lastScratchAtMs.set(joinedPlayerId, now);

        const attackDir = isValidVec3(msg.dir) ? normalizeTuple(msg.dir.x, msg.dir.y, msg.dir.z) : { x: 0, y: 0, z: 1 };
        const atkStats = saved.stats || createDefaultStats();
        const atkAdapt = Math.min(1, (atkStats.staminaAdaptation || 0) / 100);
        atkStats.energy = Math.max(0, Number((atkStats.energy - 1.6 * (1 - atkAdapt * 0.7)).toFixed(2)));
        saved.stats = atkStats;
        player.stats = atkStats;

        // Broadcast angry lunge & wildcat meow immediately so everyone sees/hears in real time!
        broadcast({
          type: 'combat:swung',
          attackerId: joinedPlayerId,
          pos: player.pos,
          voice: saved.dna.voice,
          gender: saved.dna.gender ?? 'female',
          patternSeed: saved.dna.patternSeed,
          isAngryHiss: true,
        });

        // Find closest valid target within realistic claw reach
        let targetId: string | null = null;
        let bestDist = 4.35;
        for (const [otherId, other] of activePlayers) {
          if (otherId === joinedPlayerId) continue;
          if ((faintUntilMs.get(otherId) || 0) > now) continue;
          if (other.isClimbingTree) continue;
          const dx = other.pos.x - player.pos.x;
          const dy = other.pos.y - player.pos.y;
          const dz = other.pos.z - player.pos.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < 0.05 || dist > bestDist) continue;
          const ndx = dx / dist;
          const ndy = dy / dist;
          const ndz = dz / dist;
          const dotFacing = ndx * attackDir.x + ndy * attackDir.y + ndz * attackDir.z;
          if (dist <= 2.3 || dotFacing > 0.15) {
            bestDist = dist;
            targetId = otherId;
          }
        }

        if (targetId) {
          const targetNet = activePlayers.get(targetId);
          const targetSaved = worldData.players[targetId];
          if (targetNet && targetSaved) {
            const defStats = targetSaved.stats || createDefaultStats();
            const atkGrowth = computeCatGrowthScale(saved.dna.bornAt, saved.dna.isBabyStart, now, atkStats.strength);
            const defGrowth = computeCatGrowthScale(targetSaved.dna.bornAt, targetSaved.dna.isBabyStart, now, defStats.strength);
            const atkSex = saved.dna.gender === 'male' ? 1.07 : 1.0;
            const defSex = targetSaved.dna.gender === 'male' ? 1.07 : 1.0;
            const atkRes = typeof atkStats.resistance === 'number' ? atkStats.resistance : 0;
            const defRes = typeof defStats.resistance === 'number' ? defStats.resistance : 0;
            const defHp = typeof defStats.hp === 'number' ? defStats.hp : 100;

            const variance = 0.93 + Math.random() * 0.16;
            const atkPower = Math.max(4, atkStats.strength) * (0.65 + 0.35 * (atkStats.energy / 100)) * atkGrowth * atkSex * (1 + atkRes * 0.003) * variance;
            const defPower = Math.max(4, defStats.strength) * (0.65 + 0.35 * (defStats.energy / 100)) * defGrowth * defSex * (1 + defRes * 0.0085);
            const advantage = Number(Math.max(0.42, Math.min(2.6, atkPower / Math.max(2, defPower))).toFixed(2));

            // Realistic knockback direction projected along tangent away from attacker
            const rawDx = targetNet.pos.x - player.pos.x;
            const rawDy = targetNet.pos.y - player.pos.y;
            const rawDz = targetNet.pos.z - player.pos.z;
            const tUp = normalizeTuple(targetNet.pos.x, targetNet.pos.y, targetNet.pos.z);
            const radDot = rawDx * tUp.x + rawDy * tUp.y + rawDz * tUp.z;
            const knockDir = normalizeTuple(
              rawDx - tUp.x * radDot,
              rawDy - tUp.y * radDot,
              rawDz - tUp.z * radDot,
            );

            // Damage & tiny permanent resistance gain from EVERY fight/scratch!
            const rawDmg = 13.5 * Math.pow(advantage, 0.92);
            const dmg = Math.max(4, Math.min(58, rawDmg / (1 + defRes * 0.011)));
            const nextHp = Math.max(0, Number((defHp - dmg).toFixed(1)));
            const knockedDown = advantage >= 1.18 || nextHp <= 25;
            const fainted = advantage >= 1.62 || nextHp <= 0;
            const faintDurationMs = fainted
              ? Math.round(7200 + Math.min(4800, Math.max(0, advantage - 1.2) * 3200))
              : 0;
            const knockStrength = Number(Math.min(17.5, Math.max(4.5, 6.2 * advantage)).toFixed(2));

            // Subtle toughness growth on both fighters
            atkStats.strength = Number((atkStats.strength + 0.14).toFixed(2));
            atkStats.resistance = Math.min(100, Number((atkRes + 0.18).toFixed(2)));
            atkStats.fightsCount = (atkStats.fightsCount || 0) + 1;

            defStats.hp = fainted ? 0 : nextHp;
            const defAdapt = Math.min(1, (defStats.staminaAdaptation || 0) / 100);
            defStats.energy = Math.max(0, Number((defStats.energy - 1.0 * (1 - defAdapt * 0.7)).toFixed(2)));
            defStats.resistance = Math.min(100, Number((defRes + 0.36).toFixed(2)));
            defStats.fightsCount = (defStats.fightsCount || 0) + 1;

            saved.stats = atkStats;
            targetSaved.stats = defStats;
            player.stats = atkStats;
            targetNet.stats = defStats;

            if (fainted) {
              faintUntilMs.set(targetId, now + faintDurationMs);
              targetNet.isFainted = true;
            }
            scheduleSave();

            broadcast({
              type: 'combat:hit',
              attackerId: joinedPlayerId,
              targetId,
              attackerPos: player.pos,
              targetPos: targetNet.pos,
              knockDir,
              knockStrength,
              knockedDown,
              fainted,
              faintDurationMs,
              damage: Number(dmg.toFixed(1)),
              advantage,
              attackerStats: atkStats,
              targetStats: defStats,
              attackerVoice: saved.dna.voice,
              targetVoice: targetSaved.dna.voice,
              attackerGender: saved.dna.gender ?? 'female',
              targetGender: targetSaved.dna.gender ?? 'female',
              attackerSeed: saved.dna.patternSeed,
              targetSeed: targetSaved.dna.patternSeed,
            });
          }
        }
      } else if (msg.type === 'player:select_gender') {
        if (saved.dna.genderSelected) return; // Permanent choice once confirmed on first entry
        if (msg.gender !== 'male' && msg.gender !== 'female') return;
        const oldName = saved.dna.name;
        const requestedPreserve =
          typeof msg.preserveName === 'string' ? sanitizeCatName(msg.preserveName) : '';
        let finalName: string;
        if (requestedPreserve && requestedPreserve.length >= 1) {
          finalName = requestedPreserve;
        } else {
          // Release temporary pre-gender name if no other cat owns it, then assign a unique gendered invented name
          if (!Object.values(worldData.players).some((p) => p.playerId !== joinedPlayerId && p.dna.name === oldName)) {
            usedNames.delete(oldName);
          }
          finalName = pickUniqueGenderedName(msg.gender, usedNames, saved.dna.seed ^ Date.now());
        }
        if (oldName !== finalName && !Object.values(worldData.players).some((p) => p.playerId !== joinedPlayerId && p.dna.name === oldName)) {
          usedNames.delete(oldName);
        }
        usedNames.add(finalName);
        saved.dna.name = finalName;
        saved.dna.gender = msg.gender;
        saved.dna.genderSelected = true;
        player.dna = saved.dna;
        flushSaveNow();
        broadcast({
          type: 'player:gender_updated',
          playerId: joinedPlayerId,
          dna: saved.dna,
        });
      } else if (msg.type === 'player:rename') {
        const nextName = sanitizeCatName(msg.name);
        if (!nextName || nextName.length < 1) return;
        const oldName = saved.dna.name;
        if (oldName === nextName) return;
        saved.dna.name = nextName;
        player.dna.name = nextName;
        usedNames.add(nextName);
        if (!Object.values(worldData.players).some((p) => p.dna.name === oldName)) {
          usedNames.delete(oldName);
        }
        for (const rec of Object.values(worldData.players)) {
          let changed = false;
          for (const fr of rec.friends) {
            if (fr.playerId === joinedPlayerId && fr.name !== nextName) {
              fr.name = nextName;
              changed = true;
            }
          }
          if (changed) {
            const frSession = activeSessions.get(rec.playerId);
            if (frSession && frSession.ws.readyState === WebSocket.OPEN) {
              sendJson(frSession.ws, { type: 'friend:list', friends: syncFriendEntries(rec.friends) });
            }
          }
        }
        flushSaveNow();
        broadcast({
          type: 'player:renamed',
          playerId: joinedPlayerId,
          name: nextName,
        });
      } else if (msg.type === 'player:meow') {
        if (!isValidVec3(msg.pos)) return;
        broadcast({
          type: 'player:meowed',
          playerId: joinedPlayerId,
          pos: msg.pos,
          voice: saved.dna.voice,
          gender: saved.dna.gender ?? 'female',
          patternSeed: saved.dna.patternSeed,
        });
      } else if (msg.type === 'player:chat') {
        const text = sanitizeText(msg.text, 140);
        if (!text) return;
        const chatMsg: ChatMessage = {
          id: crypto.randomUUID(),
          playerId: joinedPlayerId,
          author: saved.dna.name,
          color: saved.dna.colors.primary,
          text,
          timestamp: Date.now(),
        };
        worldData.chatHistory.push(chatMsg);
        if (worldData.chatHistory.length > 60) {
          worldData.chatHistory.shift();
        }
        scheduleSave();
        broadcast({ type: 'chat:message', message: chatMsg });
      } else if (msg.type === 'yarn:push') {
        const ball = yarnBalls.get(msg.id);
        if (!ball || !isValidVec3(msg.pos) || !isValidVec3(msg.vel) || !isValidQuat(msg.quat)) return;
        ball.pos = msg.pos;
        ball.vel = msg.vel;
        ball.quat = msg.quat;
        broadcast({ type: 'yarn:updated', ball }, joinedPlayerId);
      } else if (msg.type === 'world:pluck_fruit') {
        if (!Number.isInteger(msg.treeId) || msg.treeId < 0 || msg.treeId >= planetProps.trees.length) return;
        const fruitKind: FruitKind = VALID_FRUITS.has(msg.fruitKind) ? msg.fruitKind : 'peach';
        if (saved.heldItem) return;
        const key = String(msg.treeId);
        const now = Date.now();
        if ((worldData.treeFruitReadyAt[key] || 0) > now) return;
        const readyAtMs = now + FRUIT_REGROW_MS;
        worldData.treeFruitReadyAt[key] = readyAtMs;
        saved.heldItem = { itemType: 'fruit', fruitKind };
        player.heldItem = saved.heldItem;
        if (!saved.stats) saved.stats = createDefaultStats();
        saved.stats.strength = Number((saved.stats.strength + 0.4).toFixed(2));
        player.stats = saved.stats;
        flushSaveNow();
        sendJson(ws, { type: 'player:stats_updated', stats: saved.stats });
        broadcast({ type: 'world:fruit_plucked', treeId: msg.treeId, readyAtMs, playerId: joinedPlayerId, fruitKind });
        broadcast({ type: 'player:held_changed', playerId: joinedPlayerId, heldItem: saved.heldItem });
      } else if (msg.type === 'world:pick_potato') {
        if (!Number.isInteger(msg.plantId) || msg.plantId < 0 || msg.plantId >= planetProps.potatoPlants.length) return;
        if (saved.heldItem) return;
        const key = String(msg.plantId);
        const now = Date.now();
        if ((worldData.potatoReadyAt[key] || 0) > now) return;
        const readyAtMs = now + POTATO_REGROW_MS;
        worldData.potatoReadyAt[key] = readyAtMs;
        saved.heldItem = { itemType: 'potato' };
        player.heldItem = saved.heldItem;
        flushSaveNow();
        broadcast({ type: 'world:potato_picked', plantId: msg.plantId, readyAtMs, playerId: joinedPlayerId });
        broadcast({ type: 'player:held_changed', playerId: joinedPlayerId, heldItem: saved.heldItem });
      } else if (msg.type === 'world:drop_item') {
        if (!saved.heldItem || !isValidVec3(msg.pos)) return;
        const dir = normalizeTuple(msg.pos.x, msg.pos.y, msg.pos.z);
        const surfR = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
        const dropped: DroppedItemState = {
          id: 'item_' + crypto.randomUUID(),
          itemType: saved.heldItem.itemType,
          fruitKind: saved.heldItem.fruitKind,
          dir,
          pos: { x: dir.x * surfR, y: dir.y * surfR, z: dir.z * surfR },
          droppedBy: saved.dna.name,
          droppedAt: Date.now(),
        };
        worldData.droppedItems.push(dropped);
        if (worldData.droppedItems.length > 250) {
          worldData.droppedItems.shift();
        }
        saved.heldItem = null;
        player.heldItem = null;
        flushSaveNow();
        broadcast({ type: 'world:item_dropped', item: dropped, playerId: joinedPlayerId });
        broadcast({ type: 'player:held_changed', playerId: joinedPlayerId, heldItem: null });
      } else if (msg.type === 'world:pickup_dropped') {
        if (saved.heldItem || typeof msg.itemId !== 'string') return;
        const idx = worldData.droppedItems.findIndex((it) => it.id === msg.itemId);
        if (idx === -1) return;
        const [removed] = worldData.droppedItems.splice(idx, 1);
        saved.heldItem = { itemType: removed.itemType, fruitKind: removed.fruitKind };
        player.heldItem = saved.heldItem;
        flushSaveNow();
        broadcast({ type: 'world:item_removed', itemId: removed.id, playerId: joinedPlayerId });
        broadcast({ type: 'player:held_changed', playerId: joinedPlayerId, heldItem: saved.heldItem });
      } else if (msg.type === 'world:eat_item') {
        if (!saved.heldItem) return;
        if (!saved.stats) saved.stats = createDefaultStats();
        if (saved.heldItem.itemType === 'potato') {
          saved.stats.energy = Math.min(100, Number((saved.stats.energy + 34).toFixed(2)));
          saved.stats.strength = Number((saved.stats.strength + 1.5).toFixed(2));
          saved.stats.staminaAdaptation = Math.min(100, Number((saved.stats.staminaAdaptation + 0.6).toFixed(2)));
        } else {
          saved.stats.energy = Math.min(100, Number((saved.stats.energy + 20).toFixed(2)));
          saved.stats.strength = Number((saved.stats.strength + 0.6).toFixed(2));
          saved.stats.staminaAdaptation = Math.min(100, Number((saved.stats.staminaAdaptation + 0.25).toFixed(2)));
        }
        saved.heldItem = null;
        player.heldItem = null;
        player.stats = saved.stats;
        flushSaveNow();
        sendJson(ws, { type: 'player:stats_updated', stats: saved.stats });
        broadcast({ type: 'player:held_changed', playerId: joinedPlayerId, heldItem: null });
      } else if (msg.type === 'player:sync_stats') {
        const fb = saved.stats || createDefaultStats();
        const nextStats = sanitizeStats(msg.stats, fb);
        const permanentGrew =
          nextStats.strength > fb.strength ||
          nextStats.staminaAdaptation > fb.staminaAdaptation ||
          (nextStats.solisAdaptation ?? 0) > (fb.solisAdaptation ?? 0);
        saved.stats = nextStats;
        player.stats = nextStats;
        if (permanentGrew) flushSaveNow();
        else scheduleSave();
      } else if (msg.type === 'friend:add') {
        const friendRec = worldData.players[msg.friendId];
        if (!friendRec || msg.friendId === joinedPlayerId) return;
        if (!Array.isArray(saved.friends)) saved.friends = [];
        if (!saved.friends.some((f) => f.playerId === msg.friendId)) {
          saved.friends.push({
            playerId: friendRec.playerId,
            name: friendRec.dna.name,
            primaryColor: friendRec.dna.colors.primary,
            addedAt: Date.now(),
          });
          flushSaveNow();
        }
        sendJson(ws, { type: 'friend:list', friends: syncFriendEntries(saved.friends) });
      } else if (msg.type === 'friend:restore_backup') {
        if (!Array.isArray(msg.friends)) return;
        if (!Array.isArray(saved.friends)) saved.friends = [];
        let changed = false;
        for (const f of msg.friends.slice(0, 200)) {
          if (!f || typeof f.playerId !== 'string' || f.playerId === joinedPlayerId || f.playerId.length < 6) continue;
          const cleanId = String(f.playerId).slice(0, 80);
          if (!saved.friends.some((ex) => ex.playerId === cleanId)) {
            const known = worldData.players[cleanId];
            saved.friends.push({
              playerId: cleanId,
              name: known ? known.dna.name : (sanitizeCatName(f.name) || 'Gato'),
              primaryColor: known ? known.dna.colors.primary : (typeof f.primaryColor === 'string' ? f.primaryColor.slice(0, 16) : '#c99870'),
              addedAt: Number.isFinite(f.addedAt) ? Number(f.addedAt) : Date.now(),
            });
            changed = true;
          }
        }
        if (changed) flushSaveNow();
        sendJson(ws, { type: 'friend:list', friends: syncFriendEntries(saved.friends) });
      } else if (msg.type === 'player:teleport_to') {
        const target = activePlayers.get(msg.targetId);
        if (!target || msg.targetId === joinedPlayerId) return;
        removePlayerFromPlayground(joinedPlayerId);
        sendJson(ws, {
          type: 'player:teleport_target',
          targetId: target.playerId,
          name: target.dna.name,
          pos: target.pos,
        });
      } else if (msg.type === 'playground:seesaw_sit') {
        const ss = seesaws.get(msg.seesawId);
        if (!ss || (msg.side !== 'A' && msg.side !== 'B')) return;
        const sideArr = msg.side === 'A' ? ss.seatsA : ss.seatsB;
        const emptyIndices: number[] = [];
        for (let i = 0; i < 3; i++) {
          if (sideArr[i] === null) emptyIndices.push(i);
        }
        if (emptyIndices.length === 0) {
          sendJson(ws, {
            type: 'playground:seat_result',
            ok: false,
            kind: 'seesaw',
            id: ss.id,
            side: msg.side,
            message: 'Este extremo ya está lleno.',
          });
          return;
        }
        removePlayerFromPlayground(joinedPlayerId);
        const chosenSeat = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
        sideArr[chosenSeat] = joinedPlayerId;
        // Start a dramatic imbalance tug when both ends are occupied unequally!
        const nA = ss.seatsA.filter(Boolean).length;
        const nB = ss.seatsB.filter(Boolean).length;
        if (nA !== nB && nA > 0 && nB > 0) {
          ss.rockPhase = 0.01;
        }
        // Heavy slam impulse when jumping onto an unbalanced side
        const diff = nA - nB;
        if (diff !== 0) {
          ss.angularVel += Math.sign(diff) * (0.28 + Math.abs(diff) * 0.24);
        }
        broadcast({ type: 'playground:seesaw_updated', seesaw: ss });
        sendJson(ws, {
          type: 'playground:seat_result',
          ok: true,
          kind: 'seesaw',
          id: ss.id,
          side: msg.side,
          seatIdx: chosenSeat,
        });
      } else if (msg.type === 'playground:seesaw_leave') {
        removePlayerFromPlayground(joinedPlayerId);
      } else if (msg.type === 'playground:seesaw_rock') {
        for (const ss of seesaws.values()) {
          const onA = ss.seatsA.includes(joinedPlayerId);
          const onB = ss.seatsB.includes(joinedPlayerId);
          if (!onA && !onB) continue;
          const nA = ss.seatsA.filter(Boolean).length;
          const nB = ss.seatsB.filter(Boolean).length;
          if (nA > 0 && nA === nB) {
            // Balanced seesaw! Push down on the player's own side to rock merrily
            ss.angularVel += onA ? 1.55 : -1.55;
            ss.angularVel = Math.max(-2.6, Math.min(2.6, ss.angularVel));
          } else {
            // Unbalanced tug nudge (still settles back to heavier side)
            ss.angularVel += onA ? 0.55 : -0.55;
          }
          broadcast({ type: 'playground:seesaw_updated', seesaw: ss });
          break;
        }
      } else if (msg.type === 'playground:swing_sit') {
        const sw = swings.get(msg.swingId);
        const lvl = msg.level;
        if (!sw || (lvl !== 0 && lvl !== 1 && lvl !== 2)) return;
        const emptyIndices: number[] = [];
        for (let slot = 0; slot < 3; slot++) {
          const idx = lvl * 3 + slot;
          if (sw.seats[idx] === null) emptyIndices.push(idx);
        }
        if (emptyIndices.length === 0) {
          sendJson(ws, {
            type: 'playground:seat_result',
            ok: false,
            kind: 'swing',
            id: sw.id,
            level: lvl,
            message: 'Este nivel ya está lleno.',
          });
          return;
        }
        removePlayerFromPlayground(joinedPlayerId);
        const chosenIdx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
        const slotIdx = chosenIdx % 3;
        sw.seats[chosenIdx] = joinedPlayerId;
        sw.angVels[chosenIdx] = Math.max(-SWING_MAX_VEL, Math.min(SWING_MAX_VEL, sw.angVels[chosenIdx] - 1.15)); // brisk short initial forward sway
        broadcast({ type: 'playground:swing_updated', swing: sw });
        sendJson(ws, {
          type: 'playground:seat_result',
          ok: true,
          kind: 'swing',
          id: sw.id,
          level: lvl,
          seatIdx: slotIdx,
        });
      } else if (msg.type === 'playground:swing_pump') {
        for (const sw of swings.values()) {
          const idx = sw.seats.indexOf(joinedPlayerId);
          if (idx === -1) continue;
          const ang = sw.angles[idx];
          const vel = sw.angVels[idx];
          const energy = 0.5 * vel * vel + SWING_G_OVER_L * (1 - Math.cos(ang));
          const headroom = Math.max(0, 1 - energy / SWING_MAX_ENERGY);
          const phase = 0.38 + 0.62 * Math.pow(Math.max(0, Math.cos(ang)), 1.25);
          const dir =
            Math.abs(vel) > 0.12
              ? Math.sign(vel)
              : Math.abs(ang) > 0.08
                ? -Math.sign(ang)
                : -1;
          const speedBoost = (0.34 + 0.44 * phase) * Math.pow(headroom, 0.68);
          sw.angVels[idx] = Math.max(-SWING_MAX_VEL, Math.min(SWING_MAX_VEL, vel + dir * speedBoost));
          broadcast({ type: 'playground:swing_updated', swing: sw });
          break;
        }
      } else if (msg.type === 'playground:swing_leave') {
        removePlayerFromPlayground(joinedPlayerId);
      } else if (msg.type === 'ship:sit') {
        const sh = ships.get(msg.shipId);
        const seatIdx = Math.floor(Number(msg.seatIdx));
        if (!sh || !Number.isInteger(seatIdx) || seatIdx < 0 || seatIdx > 6) return;
        // Strict exclusivity: nobody can occupy or displace a taken seat!
        if (sh.seats[seatIdx] !== null && sh.seats[seatIdx] !== joinedPlayerId) {
          sendJson(ws, {
            type: 'ship:seat_result',
            ok: false,
            shipId: sh.id,
            message: seatIdx === 6 ? 'El asiento del conductor ya está ocupado.' : 'Ese asiento ya está ocupado.',
          });
          return;
        }
        removePlayerFromPlayground(joinedPlayerId);
        sh.seats[seatIdx] = joinedPlayerId;
        broadcast({ type: 'ship:updated', ship: sh });
        sendJson(ws, { type: 'ship:seat_result', ok: true, shipId: sh.id, seatIdx });
      } else if (msg.type === 'ship:leave') {
        removePlayerFromShips(joinedPlayerId);
      } else if (msg.type === 'ship:update') {
        const sh = ships.get(msg.shipId);
        if (!sh || sh.seats[6] !== joinedPlayerId) return; // ONLY the seated driver controls flight!
        if (!isValidVec3(msg.pos) || !isValidQuat(msg.quat) || !isValidVec3(msg.vel)) return;
        const mainLenS = Math.hypot(msg.pos.x, msg.pos.y, msg.pos.z);
        if (!Number.isFinite(mainLenS) || mainLenS < 10) return;
        const mDirX = msg.pos.x / mainLenS;
        const mDirY = msg.pos.y / mainLenS;
        const mDirZ = msg.pos.z / mainLenS;
        const mainMinR = getPlanetSurfaceRadius(mDirX, mDirY, mDirZ);
        const mainAltS = mainLenS - mainMinR;

        const p2DxS = msg.pos.x - PLANET2_CENTER.x;
        const p2DyS = msg.pos.y - PLANET2_CENTER.y;
        const p2DzS = msg.pos.z - PLANET2_CENTER.z;
        const p2LenS = Math.hypot(p2DxS, p2DyS, p2DzS);
        if (!Number.isFinite(p2LenS) || p2LenS < 10) return;
        const p2DirX = p2DxS / p2LenS;
        const p2DirY = p2DyS / p2LenS;
        const p2DirZ = p2DzS / p2LenS;
        const p2MinR = getPlanet2SurfaceRadius(p2DirX, p2DirY, p2DirZ);
        const p2AltS = p2LenS - p2MinR;

        const inMainAtmo = mainAltS < SHIP_GRAVITY_MAX_ALT;
        const inSolisAtmo = p2AltS < PLANET2_SHIP_GRAVITY_MAX_ALT;

        if (!inMainAtmo && !inSolisAtmo) {
          // Deep space: preserve exact 3D position with zero planetary clamping or pull
          sh.pos = { x: msg.pos.x, y: msg.pos.y, z: msg.pos.z };
          sh.isInSpace = true;
        } else {
          const onSolis = inSolisAtmo && (!inMainAtmo || p2AltS < mainAltS);
          const cX = onSolis ? PLANET2_CENTER.x : 0;
          const cY = onSolis ? PLANET2_CENTER.y : 0;
          const cZ = onSolis ? PLANET2_CENTER.z : 0;
          const dirX = onSolis ? p2DirX : mDirX;
          const dirY = onSolis ? p2DirY : mDirY;
          const dirZ = onSolis ? p2DirZ : mDirZ;
          const minR = onSolis ? p2MinR : mainMinR;
          const pLen = onSolis ? p2LenS : mainLenS;
          const finalR = Math.max(minR, pLen);
          sh.pos = { x: cX + dirX * finalR, y: cY + dirY * finalR, z: cZ + dirZ * finalR };
          sh.isInSpace = false;
        }
        sh.quat = msg.quat;
        sh.vel = msg.vel;
        sh.thrustUp = Boolean(msg.thrustUp);
        sh.thrustDown = Boolean(msg.thrustDown);
        broadcast({ type: 'ship:updated', ship: sh }, joinedPlayerId);
      } else if (msg.type === 'house:door_toggle') {
        const h = houses.get(msg.houseId);
        const rec = worldData.players[joinedPlayerId];
        if (!h || !rec) return;
        const ownsKey = h.keyOwnerId === joinedPlayerId;
        if (msg.door === 'front') {
          if (h.frontLocked) {
            // ONLY the specific player holding THIS house's exclusive key can unlock/open a locked door!
            if (!ownsKey) return;
            h.frontLocked = false;
            h.frontOpen = true;
          } else {
            h.frontOpen = !h.frontOpen;
          }
        } else if (msg.door === 'left') {
          h.roomLeftOpen = !h.roomLeftOpen;
        } else if (msg.door === 'right') {
          h.roomRightOpen = !h.roomRightOpen;
        }
        broadcast({ type: 'house:updated', house: h });
      } else if (msg.type === 'house:lock_toggle') {
        const h = houses.get(msg.houseId);
        const rec = worldData.players[joinedPlayerId];
        if (!h || !rec) return;
        // STRICT RULE: ONLY the exact player who holds THIS house's key can lock OR unlock (inside or outside!)
        if (h.keyOwnerId !== joinedPlayerId) return;
        h.frontLocked = !h.frontLocked;
        if (h.frontLocked && h.frontOpen) {
          h.frontOpen = false;
        }
        broadcast({ type: 'house:updated', house: h });
      } else if (msg.type === 'house:take_key') {
        const h = houses.get(msg.houseId);
        const rec = worldData.players[joinedPlayerId];
        if (!h || !rec) return;
        // Exclusive single key: nobody else can take a key while another player holds it!
        if (h.keyOwnerId && h.keyOwnerId !== joinedPlayerId) return;
        h.keyOwnerId = joinedPlayerId;
        const cur = Array.isArray(rec.houseKeys) ? [...rec.houseKeys] : [];
        if (!cur.includes(msg.houseId)) {
          cur.push(msg.houseId);
          rec.houseKeys = cur;
        }
        scheduleSave();
        sendJson(ws, { type: 'player:house_keys_updated', houseKeys: cur });
        broadcast({ type: 'house:updated', house: h });
      } else if (msg.type === 'house:return_key') {
        const h = houses.get(msg.houseId);
        const rec = worldData.players[joinedPlayerId];
        if (!h || !rec) return;
        // Only the actual key holder can hang the key back in its place!
        if (h.keyOwnerId && h.keyOwnerId !== joinedPlayerId) return;
        h.keyOwnerId = null;
        const cur = Array.isArray(rec.houseKeys) ? rec.houseKeys.filter((k) => k !== msg.houseId) : [];
        rec.houseKeys = cur;
        scheduleSave();
        sendJson(ws, { type: 'player:house_keys_updated', houseKeys: cur });
        broadcast({ type: 'house:updated', house: h });
      } else if (msg.type === 'unicorn:mount') {
        const herd = worldData.unicorns;
        if (!herd) return;
        const target = herd.find((u) => u.id === msg.unicornId);
        if (!target) {
          sendJson(ws, { type: 'unicorn:mount_result', ok: false, unicornId: msg.unicornId, message: 'No se encontró ese unicornio.' });
          return;
        }
        if (target.riderId && target.riderId !== joinedPlayerId) {
          sendJson(ws, { type: 'unicorn:mount_result', ok: false, unicornId: msg.unicornId, message: 'Otro gato ya va montado en este unicornio.' });
          return;
        }
        removePlayerFromPlayground(joinedPlayerId);
        target.riderId = joinedPlayerId;
        target.speed = 0;
        target.behavior = 'idle';
        target.behaviorTimer = 6;
        // Drop active courtship pairing if one partner gets ridden
        for (const [key, pair] of unicornCourtPairs.entries()) {
          if (pair.maleId === target.id || pair.femaleId === target.id) {
            unicornCourtPairs.delete(key);
          }
        }
        sendJson(ws, { type: 'unicorn:mount_result', ok: true, unicornId: target.id });
        broadcast({ type: 'unicorn:voice', unicornId: target.id, kind: 'call' });
        broadcast({ type: 'unicorn:sync', unicorns: herd });
      } else if (msg.type === 'unicorn:dismount') {
        removePlayerFromUnicorns(joinedPlayerId);
      } else if (msg.type === 'unicorn:ride_input') {
        const herd = worldData.unicorns;
        if (!herd) return;
        const target = herd.find((u) => u.id === msg.unicornId);
        if (!target || target.riderId !== joinedPlayerId) return;
        if (
          !msg.dir ||
          !Number.isFinite(msg.dir.x) ||
          !Number.isFinite(msg.dir.y) ||
          !Number.isFinite(msg.dir.z) ||
          !Number.isFinite(msg.yaw) ||
          !Number.isFinite(msg.speed)
        ) {
          return;
        }
        const nDir = normalizeTuple(msg.dir.x, msg.dir.y, msg.dir.z);
        const surfR = getPlanet2SurfaceRadius(nDir.x, nDir.y, nDir.z);
        target.dir = nDir;
        target.targetDir = nDir;
        target.pos = { x: nDir.x * surfR, y: nDir.y * surfR, z: nDir.z * surfR };
        target.yaw = msg.yaw;
        target.speed = Math.max(0, Math.min(14.5, msg.speed));
        target.behavior = msg.behavior === 'trot' ? 'trot' : msg.behavior === 'walk' ? 'walk' : 'idle';
        target.behaviorTimer = 4;
      }
    });

    ws.on('close', () => {
      if (!joinedPlayerId) return;
      const cur = activeSessions.get(joinedPlayerId);
      if (cur && cur.ws === ws) {
        removePlayerFromPlayground(joinedPlayerId);
        activeSessions.delete(joinedPlayerId);
        activePlayers.delete(joinedPlayerId);
        flushSaveNow();
        broadcast({ type: 'player:left', playerId: joinedPlayerId });
        broadcast({ type: 'player:roster', players: Array.from(activePlayers.values()) });
      }
    });
  });

  // Authoritative real-time physics loop for seesaws & 3-tier swings (4 substeps, 20 Hz broadcast when active)
  const playgroundDt = 1 / 20;
  const playgroundSubSteps = 4;
  const playgroundSubDt = playgroundDt / playgroundSubSteps;
  let playgroundTick = 0;
  setInterval(() => {
    const shouldBroadcast = ++playgroundTick % 2 === 0;
    for (const ss of seesaws.values()) {
      const nA = ss.seatsA.filter(Boolean).length;
      const nB = ss.seatsB.filter(Boolean).length;
      const diff = nA - nB;
      const prevAngle = ss.angle;
      const prevVel = ss.angularVel;

      for (let s = 0; s < playgroundSubSteps; s++) {
        if (nA === 0 && nB === 0) {
          // Empty: smoothly return to level
          const acc = -14 * ss.angle - 5.5 * ss.angularVel;
          ss.angularVel += acc * playgroundSubDt;
          ss.angle += ss.angularVel * playgroundSubDt;
          ss.rockPhase = 0;
        } else if (diff === 0) {
          // Balanced (1v1, 2v2, 3v3): lively rocking back & forth!
          ss.rockPhase += playgroundSubDt * 2.1;
          const target = Math.sin(ss.rockPhase) * (SEESAW_MAX_ANGLE * 0.85);
          const acc = -10 * (ss.angle - target) - 2.6 * ss.angularVel;
          ss.angularVel += acc * playgroundSubDt;
          ss.angle += ss.angularVel * playgroundSubDt;
        } else if (nA === 0 || nB === 0) {
          // One side completely empty:
          const heavy = Math.max(nA, nB);
          const sign = Math.sign(diff);
          const target = sign * SEESAW_MAX_ANGLE;
          const stiffness = heavy === 1 ? 10 : heavy === 2 ? 22 : 38;
          const damping = heavy === 1 ? 5.2 : heavy === 2 ? 4.4 : 4.2;
          ss.angularVel += (-stiffness * (ss.angle - target) - damping * ss.angularVel) * playgroundSubDt;
          ss.angle += ss.angularVel * playgroundSubDt;
          ss.rockPhase = 0;
        } else {
          // BOTH ends occupied unequally (2v1, 3v2, 3v1):
          const absDiff = Math.abs(diff);
          const heavy = Math.max(nA, nB);
          const sign = Math.sign(diff);
          const target = sign * SEESAW_MAX_ANGLE;
          if (ss.rockPhase > 0 && ss.rockPhase < 2.4) {
            ss.rockPhase += playgroundSubDt;
            const tug = Math.sin(ss.rockPhase * 5.2) * (1 - ss.rockPhase / 2.4) * (absDiff >= 2 ? 0.08 : 0.16);
            const tugTarget = target * (0.35 + 0.65 * (ss.rockPhase / 2.4)) - sign * tug;
            const speedStiff = absDiff >= 2 ? 28 : heavy === 3 ? 16 : 11;
            ss.angularVel += (-speedStiff * (ss.angle - tugTarget) - 4.0 * ss.angularVel) * playgroundSubDt;
          } else {
            const speedStiff = absDiff >= 2 ? 32 : heavy === 3 ? 24 : 15;
            const damp = absDiff >= 2 ? 4.2 : 4.8;
            ss.angularVel += (-speedStiff * (ss.angle - target) - damp * ss.angularVel) * playgroundSubDt;
          }
          ss.angle += ss.angularVel * playgroundSubDt;
        }

        if (ss.angle > SEESAW_MAX_ANGLE) {
          ss.angle = SEESAW_MAX_ANGLE;
          ss.angularVel = Math.abs(ss.angularVel) > 0.18 ? -Math.abs(ss.angularVel) * 0.34 : 0;
        } else if (ss.angle < -SEESAW_MAX_ANGLE) {
          ss.angle = -SEESAW_MAX_ANGLE;
          ss.angularVel = Math.abs(ss.angularVel) > 0.18 ? Math.abs(ss.angularVel) * 0.34 : 0;
        }
      }
      if (Math.abs(ss.angle) < 0.001 && Math.abs(ss.angularVel) < 0.002 && nA === 0 && nB === 0) {
        ss.angle = 0;
        ss.angularVel = 0;
      }
      if (Math.abs(ss.angle - prevAngle) > 0.0012 || Math.abs(ss.angularVel - prevVel) > 0.012) {
        broadcast({ type: 'playground:seesaw_updated', seesaw: ss });
      }
    }

    for (const sw of swings.values()) {
      let dirty = false;
      for (let i = 0; i < 9; i++) {
        let ang = sw.angles[i];
        let vel = sw.angVels[i];
        const prevAng = ang;
        const prevVel = vel;
        if (Math.abs(ang) < 0.0008 && Math.abs(vel) < 0.002) {
          sw.angles[i] = 0;
          sw.angVels[i] = 0;
          continue;
        }
        // True natural 4-substep pendulum with quadratic air drag & zero artificial apex wall (matches client 1:1!)
        for (let s = 0; s < playgroundSubSteps; s++) {
          const drag = -(SWING_LINEAR_DRAG + SWING_QUAD_DRAG * Math.abs(vel)) * vel;
          const acc = -SWING_G_OVER_L * Math.sin(ang) + drag;
          vel += acc * playgroundSubDt;
          ang += vel * playgroundSubDt;
          if (ang > SWING_MAX_ANGLE) {
            ang = SWING_MAX_ANGLE;
            if (vel > 0) vel = -vel * 0.12;
          } else if (ang < -SWING_MAX_ANGLE) {
            ang = -SWING_MAX_ANGLE;
            if (vel < 0) vel = -vel * 0.12;
          }
        }
        if (Math.abs(ang - prevAng) > 0.0015 || Math.abs(vel - prevVel) > 0.01) {
          dirty = true;
        }
        sw.angles[i] = ang;
        sw.angVels[i] = vel;
      }
      if (dirty) {
        broadcast({ type: 'playground:swing_updated', swing: sw });
      }
    }

    // Unmanned hover-ship physics: fall smoothly under gravity if airborne inside planet atmosphere;
    // float peacefully in place if left out in zero-G outer space!
    for (const sh of ships.values()) {
      if (sh.seats[6] !== null) continue; // Seated driver simulates flight live
      const mainLenS = Math.hypot(sh.pos.x, sh.pos.y, sh.pos.z);
      const p2DxS = sh.pos.x - PLANET2_CENTER.x;
      const p2DyS = sh.pos.y - PLANET2_CENTER.y;
      const p2DzS = sh.pos.z - PLANET2_CENTER.z;
      const p2LenS = Math.hypot(p2DxS, p2DyS, p2DzS);
      if (mainLenS < 1 || p2LenS < 1) continue;
      const mUx = sh.pos.x / mainLenS;
      const mUy = sh.pos.y / mainLenS;
      const mUz = sh.pos.z / mainLenS;
      const mainGroundR = getPlanetSurfaceRadius(mUx, mUy, mUz);
      const mainAlt = mainLenS - mainGroundR;
      const p2Ux = p2DxS / p2LenS;
      const p2Uy = p2DyS / p2LenS;
      const p2Uz = p2DzS / p2LenS;
      const p2GroundR = getPlanet2SurfaceRadius(p2Ux, p2Uy, p2Uz);
      const p2Alt = p2LenS - p2GroundR;
      const inMainAtmo = mainAlt < SHIP_GRAVITY_MAX_ALT;
      const inSolisAtmo = p2Alt < PLANET2_SHIP_GRAVITY_MAX_ALT;
      if (!inMainAtmo && !inSolisAtmo) {
        if (!sh.isInSpace || Math.hypot(sh.vel.x, sh.vel.y, sh.vel.z) > 0.05) {
          sh.vel = {
            x: sh.vel.x * 0.96,
            y: sh.vel.y * 0.96,
            z: sh.vel.z * 0.96,
          };
          sh.isInSpace = true;
          if (shouldBroadcast) broadcast({ type: 'ship:updated', ship: sh });
        }
        continue;
      }
      const onSolis = inSolisAtmo && (!inMainAtmo || p2Alt < mainAlt);
      const cX = onSolis ? PLANET2_CENTER.x : 0;
      const cY = onSolis ? PLANET2_CENTER.y : 0;
      const cZ = onSolis ? PLANET2_CENTER.z : 0;
      const ux = onSolis ? p2Ux : mUx;
      const uy = onSolis ? p2Uy : mUy;
      const uz = onSolis ? p2Uz : mUz;
      const groundR = onSolis ? p2GroundR : mainGroundR;
      const maxAlt = onSolis ? PLANET2_SHIP_GRAVITY_MAX_ALT : SHIP_GRAVITY_MAX_ALT;
      const gravAccel = onSolis ? PLANET2_SHIP_GRAVITY_ACCEL : SHIP_GRAVITY_ACCEL;
      const alt = onSolis ? p2Alt : mainAlt;
      if (alt > 0.03 || Math.abs(sh.vel.x) > 0.05 || Math.abs(sh.vel.y) > 0.05 || Math.abs(sh.vel.z) > 0.05) {
        sh.isInSpace = false;
        const gravFactor = Math.max(0, 1 - Math.max(0, alt - (maxAlt - 30)) / 30);
        sh.vel.x -= ux * gravAccel * gravFactor * playgroundDt;
        sh.vel.y -= uy * gravAccel * gravFactor * playgroundDt;
        sh.vel.z -= uz * gravAccel * gravFactor * playgroundDt;
        // Soft atmospheric drag
        sh.vel.x *= 0.985;
        sh.vel.y *= 0.985;
        sh.vel.z *= 0.985;
        let nx = sh.pos.x + sh.vel.x * playgroundDt;
        let ny = sh.pos.y + sh.vel.y * playgroundDt;
        let nz = sh.pos.z + sh.vel.z * playgroundDt;
        const nrx = nx - cX;
        const nry = ny - cY;
        const nrz = nz - cZ;
        const nl = Math.hypot(nrx, nry, nrz) || 1;
        const nux = nrx / nl;
        const nuy = nry / nl;
        const nuz = nrz / nl;
        const nGround = onSolis
          ? getPlanet2SurfaceRadius(nux, nuy, nuz)
          : getPlanetSurfaceRadius(nux, nuy, nuz);
        if (nl <= nGround) {
          nx = cX + nux * nGround;
          ny = cY + nuy * nGround;
          nz = cZ + nuz * nGround;
          sh.vel = { x: 0, y: 0, z: 0 };
        }
        sh.pos = { x: nx, y: ny, z: nz };
        if (shouldBroadcast) broadcast({ type: 'ship:updated', ship: sh });
      }
    }
  }, 50);

  // Authoritative Solis Unicorn Herd simulation (roaming, grazing, courtship, 24h pregnancy, twins, 24h growth)
  if (!Array.isArray(worldData.unicorns) || worldData.unicorns.length === 0) {
    worldData.unicorns = createFoundingUnicorns(Date.now());
    flushSaveNow();
  }
  const unicornCourtPairs = new Map<string, { maleId: string; femaleId: string; startMs: number }>();
  let unicornTickCount = 0;

  const dotVec = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
    a.x * b.x + a.y * b.y + a.z * b.z;

  const stepDirToward = (
    cur: { x: number; y: number; z: number },
    tgt: { x: number; y: number; z: number },
    maxArcMeters: number,
  ) => {
    const d = Math.max(-1, Math.min(1, dotVec(cur, tgt)));
    const ang = Math.acos(d);
    if (ang < 1e-4) return cur;
    const stepAng = Math.min(ang, maxArcMeters / PLANET2_RADIUS);
    const t = stepAng / ang;
    return normalizeTuple(
      cur.x + (tgt.x - cur.x) * t,
      cur.y + (tgt.y - cur.y) * t,
      cur.z + (tgt.z - cur.z) * t,
    );
  };

  const dirToHeadingYaw = (
    up: { x: number; y: number; z: number },
    moveDir: { x: number; y: number; z: number },
  ): number => {
    const ref = Math.abs(up.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    let ex = ref.y * up.z - ref.z * up.y;
    let ey = ref.z * up.x - ref.x * up.z;
    let ez = ref.x * up.y - ref.y * up.x;
    const el = Math.hypot(ex, ey, ez) || 1;
    ex /= el; ey /= el; ez /= el;
    const nx = up.y * ez - up.z * ey;
    const ny = up.z * ex - up.x * ez;
    const nz = up.x * ey - up.y * ex;
    const lx = dotVec(moveDir, { x: ex, y: ey, z: ez });
    const lz = dotVec(moveDir, { x: nx, y: ny, z: nz });
    return Math.atan2(lx, lz);
  };

  setInterval(() => {
    const herd = worldData.unicorns!;
    const nowMs = Date.now();
    const dt = 0.5;
    unicornTickCount++;
    let shouldSave = false;

    const byId = new Map<string, UnicornNetState>();
    const usedUnicornNames = new Set<string>();
    for (const u of herd) {
      byId.set(u.id, u);
      usedUnicornNames.add(u.dna.name.toLowerCase());
    }

    // 1. Check births (exact 24h pregnancy dueAt!)
    const newFoals: UnicornNetState[] = [];
    for (const mom of herd) {
      if (!mom.pregnancy || nowMs < mom.pregnancy.dueAt) continue;
      const preg = mom.pregnancy;
      mom.pregnancy = null;
      mom.breedCooldownUntil = nowMs + UNICORN_POST_BIRTH_COOLDOWN_MS;
      shouldSave = true;

      const room = UNICORN_MAX_HERD - (herd.length + newFoals.length);
      if (room <= 0) continue;

      const isTwins = room >= 2 && Math.random() < UNICORN_TWIN_CHANCE;
      const count = isTwins ? 2 : 1;
      const batchFoals: UnicornNetState[] = [];
      const twinIds = [
        `uni_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
        `uni_${nowMs}_${Math.random().toString(36).slice(2, 7)}_b`,
      ];

      for (let k = 0; k < count; k++) {
        const gender = Math.random() < 0.5 ? 'male' : 'female';
        const seed = ((nowMs ^ (mom.dna.seed * 31) ^ (preg.fatherDNA.seed * 17) ^ (k * 9973)) >>> 0);
        const foalDNA = breedUnicornDNA(mom.dna, preg.fatherDNA, gender, usedUnicornNames, seed, isTwins);
        foalDNA.motherId = mom.id;
        foalDNA.fatherId = preg.fatherId;
        foalDNA.twinSiblingId = isTwins ? twinIds[1 - k] : null;
        usedUnicornNames.add(foalDNA.name.toLowerCase());

        const offset = getSolisTangentPoint(mom.dir, (k === 0 ? 1 : -1) * 2.4, -1.6 + k * 0.8);
        const foal: UnicornNetState = {
          id: twinIds[k],
          dna: foalDNA,
          bornAt: nowMs,
          isFounder: false,
          pos: offset.pos,
          dir: offset.dir,
          yaw: mom.yaw + (k === 0 ? 0.25 : -0.25),
          speed: 0,
          behavior: 'follow_mom',
          targetDir: mom.dir,
          behaviorTimer: 4,
          pregnancy: null,
          breedCooldownUntil: nowMs,
          lastVoiceAt: nowMs,
          offspringCount: 0,
        };
        batchFoals.push(foal);
        newFoals.push(foal);
      }

      mom.offspringCount += batchFoals.length;
      const dad = byId.get(preg.fatherId);
      if (dad) dad.offspringCount += batchFoals.length;

      broadcast({
        type: 'unicorn:born',
        foals: batchFoals,
        motherName: mom.dna.name,
        fatherName: preg.fatherName,
        isTwins,
      });
      broadcast({ type: 'unicorn:voice', unicornId: mom.id, kind: 'birth' });
    }

    if (newFoals.length > 0) {
      herd.push(...newFoals);
      for (const f of newFoals) byId.set(f.id, f);
      flushSaveNow();
    }

    // 2. Random courtship pairing between mature males & available mature females
    if (herd.length < UNICORN_MAX_HERD) {
      const busyIds = new Set<string>();
      for (const pair of unicornCourtPairs.values()) {
        busyIds.add(pair.maleId);
        busyIds.add(pair.femaleId);
      }

      const readyMales = herd.filter(
        (u) =>
          u.dna.gender === 'male' &&
          !u.riderId &&
          isUnicornMature(u, nowMs) &&
          nowMs >= u.breedCooldownUntil &&
          !busyIds.has(u.id),
      );
      const readyFemales = herd.filter(
        (u) =>
          u.dna.gender === 'female' &&
          !u.riderId &&
          isUnicornMature(u, nowMs) &&
          !u.pregnancy &&
          nowMs >= u.breedCooldownUntil &&
          !busyIds.has(u.id),
      );

      if (readyMales.length > 0 && readyFemales.length > 0 && Math.random() < 0.08) {
        const male = readyMales[Math.floor(Math.random() * readyMales.length)];
        const female = readyFemales[Math.floor(Math.random() * readyFemales.length)];
        const key = `${male.id}:${female.id}`;
        unicornCourtPairs.set(key, { maleId: male.id, femaleId: female.id, startMs: nowMs });
        male.behavior = 'court';
        female.behavior = 'court';
        broadcast({ type: 'unicorn:voice', unicornId: male.id, kind: 'court' });
      }
    }

    // Advance active courtships -> conceive for exact 1 day (24h)!
    for (const [key, pair] of unicornCourtPairs.entries()) {
      const male = byId.get(pair.maleId);
      const female = byId.get(pair.femaleId);
      if (!male || !female || female.pregnancy) {
        unicornCourtPairs.delete(key);
        continue;
      }
      const d = Math.max(-1, Math.min(1, dotVec(male.dir, female.dir)));
      const distM = Math.acos(d) * PLANET2_RADIUS;
      male.targetDir = female.dir;
      female.targetDir = male.dir;

      if (distM > 5.2) {
        male.behavior = 'trot';
        male.speed = 6.2;
        female.behavior = 'walk';
        female.speed = 1.6;
      } else {
        male.behavior = 'court';
        female.behavior = 'court';
        male.speed = 0;
        female.speed = 0;
        male.yaw = dirToHeadingYaw(male.dir, {
          x: female.dir.x - male.dir.x,
          y: female.dir.y - male.dir.y,
          z: female.dir.z - male.dir.z,
        });
        female.yaw = dirToHeadingYaw(female.dir, {
          x: male.dir.x - female.dir.x,
          y: male.dir.y - female.dir.y,
          z: male.dir.z - female.dir.z,
        });
        if (nowMs - pair.startMs > 8500) {
          female.pregnancy = {
            fatherId: male.id,
            fatherName: male.dna.name,
            fatherDNA: male.dna,
            conceivedAt: nowMs,
            dueAt: nowMs + UNICORN_PREGNANCY_MS,
          };
          male.breedCooldownUntil = nowMs + UNICORN_MALE_COOLDOWN_MS;
          male.behavior = 'idle';
          female.behavior = 'graze';
          male.behaviorTimer = 5;
          female.behaviorTimer = 7;
          unicornCourtPairs.delete(key);
          shouldSave = true;
          broadcast({ type: 'unicorn:voice', unicornId: female.id, kind: 'court' });
        }
      }
    }

    // 3. Natural herd locomotion, grazing, resting & foal following
    for (const u of herd) {
      if (u.riderId) {
        // Ridden unicorns are controlled live by their rider
        continue;
      }
      const inCourt = Array.from(unicornCourtPairs.values()).some(
        (p) => p.maleId === u.id || p.femaleId === u.id,
      );
      if (!inCourt) {
        u.behaviorTimer -= dt;
        const isFoal = !isUnicornMature(u, nowMs);
        const mom = isFoal && u.dna.motherId ? byId.get(u.dna.motherId) : null;

        if (mom) {
          const dMom = Math.acos(Math.max(-1, Math.min(1, dotVec(u.dir, mom.dir)))) * PLANET2_RADIUS;
          if (dMom > 6.5) {
            u.behavior = dMom > 14 ? 'trot' : 'follow_mom';
            u.targetDir = mom.dir;
            u.speed = dMom > 14 ? 5.8 : 2.8;
          } else if (u.behaviorTimer <= 0) {
            const roll = Math.random();
            if (roll < 0.35) {
              u.behavior = 'graze';
              u.speed = 0;
              u.behaviorTimer = 5 + Math.random() * 6;
            } else if (roll < 0.65) {
              u.behavior = 'idle';
              u.speed = 0;
              u.behaviorTimer = 4 + Math.random() * 5;
            } else if (roll < 0.85) {
              const p = getSolisTangentPoint(mom.dir, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
              u.behavior = 'walk';
              u.targetDir = p.dir;
              u.speed = 2.4;
              u.behaviorTimer = 4 + Math.random() * 4;
            } else {
              u.behavior = 'rest';
              u.speed = 0;
              u.behaviorTimer = 8 + Math.random() * 8;
            }
          }
        } else if (u.behaviorTimer <= 0) {
          const roll = Math.random();
          const isPregnant = Boolean(u.pregnancy);
          if (roll < u.dna.animation.grazeHabit * 0.62) {
            u.behavior = 'graze';
            u.speed = 0;
            u.behaviorTimer = 7 + Math.random() * 9;
          } else if (roll < 0.72) {
            // Roam naturally within the lush sunlit Solis herd plain (~52m radius)
            const ang = Math.random() * Math.PI * 2;
            const dist = 10 + Math.random() * 42;
            const p = getSolisTangentPoint(SOLIS_HERD_CENTER_DIR, Math.cos(ang) * dist, Math.sin(ang) * dist);
            u.behavior = !isPregnant && Math.random() < u.dna.animation.pranceSpirit * 0.45 ? 'trot' : 'walk';
            u.targetDir = p.dir;
            u.speed = u.behavior === 'trot' ? 5.6 + Math.random() * 1.4 : 2.3 + Math.random() * 0.9;
            u.behaviorTimer = 6 + Math.random() * 8;
          } else if (roll < (isPregnant ? 0.90 : 0.84)) {
            u.behavior = 'rest';
            u.speed = 0;
            u.behaviorTimer = 9 + Math.random() * 9;
          } else {
            u.behavior = 'idle';
            u.speed = 0;
            u.behaviorTimer = 5 + Math.random() * 6;
          }
        }
      }

      if (u.speed > 0.1) {
        const dToTgt = Math.acos(Math.max(-1, Math.min(1, dotVec(u.dir, u.targetDir)))) * PLANET2_RADIUS;
        if (dToTgt < 1.8) {
          u.speed = 0;
          if (!inCourt) u.behavior = 'graze';
          u.behaviorTimer = 5 + Math.random() * 5;
        } else {
          const prevDir = u.dir;
          u.dir = stepDirToward(u.dir, u.targetDir, u.speed * dt);
          const r = getPlanet2SurfaceRadius(u.dir.x, u.dir.y, u.dir.z);
          u.pos = { x: u.dir.x * r, y: u.dir.y * r, z: u.dir.z * r };
          u.yaw = dirToHeadingYaw(u.dir, {
            x: u.dir.x - prevDir.x,
            y: u.dir.y - prevDir.y,
            z: u.dir.z - prevDir.z,
          });
        }
      }

      // Occasional soft ambient unicorn whinny/nicker
      if (nowMs - u.lastVoiceAt > 24_000 + (u.dna.seed % 18_000) && Math.random() < 0.045) {
        u.lastVoiceAt = nowMs;
        broadcast({ type: 'unicorn:voice', unicornId: u.id, kind: 'call' });
      }
    }

    // 4. Gentle physical unicorn-to-unicorn separation so unicorns never overlap
    for (let i = 0; i < herd.length; i++) {
      const a = herd[i];
      for (let j = i + 1; j < herd.length; j++) {
        const b = herd[j];
        const dx = b.dir.x - a.dir.x;
        const dy = b.dir.y - a.dir.y;
        const dz = b.dir.z - a.dir.z;
        const chordSq = dx * dx + dy * dy + dz * dz;
        const dMeters = Math.sqrt(chordSq) * PLANET2_RADIUS;
        const minDist = 2.9 * ((a.dna.morphology.heightScale + b.dna.morphology.heightScale) * 0.5);
        if (dMeters < minDist) {
          const safeLen = Math.sqrt(chordSq) || 1e-4;
          const nx = dx / safeLen;
          const ny = dy / safeLen;
          const nz = dz / safeLen;
          const pushArc = ((minDist - dMeters) * 0.5) / PLANET2_RADIUS;
          if (!a.riderId) {
            a.dir = normalizeTuple(a.dir.x - nx * pushArc, a.dir.y - ny * pushArc, a.dir.z - nz * pushArc);
            const ra = getPlanet2SurfaceRadius(a.dir.x, a.dir.y, a.dir.z);
            a.pos = { x: a.dir.x * ra, y: a.dir.y * ra, z: a.dir.z * ra };
          }
          if (!b.riderId) {
            b.dir = normalizeTuple(b.dir.x + nx * pushArc, b.dir.y + ny * pushArc, b.dir.z + nz * pushArc);
            const rb = getPlanet2SurfaceRadius(b.dir.x, b.dir.y, b.dir.z);
            b.pos = { x: b.dir.x * rb, y: b.dir.y * rb, z: b.dir.z * rb };
          }
        }
      }
    }

    if (shouldSave || unicornTickCount % 60 === 0) {
      scheduleSave();
    }
    if (activeSessions.size > 0) {
      broadcast({ type: 'unicorn:sync', unicorns: herd });
    }
  }, 500);

  // Periodic heartbeat & stale-socket pruning so online counts stay 100% accurate
  setInterval(() => {
    let prunedAny = false;
    for (const [pid, session] of activeSessions.entries()) {
      if (!session.isAlive) {
        removePlayerFromPlayground(pid);
        activeSessions.delete(pid);
        activePlayers.delete(pid);
        prunedAny = true;
        try {
          session.ws.terminate();
        } catch {
          // ignore
        }
        broadcast({ type: 'player:left', playerId: pid });
        continue;
      }
      session.isAlive = false;
      if (session.ws.readyState === WebSocket.OPEN) {
        session.ws.ping();
      }
    }
    if (prunedAny) {
      broadcast({ type: 'player:roster', players: Array.from(activePlayers.values()) });
    }
  }, 15000);

  // Mount Vite middleware in dev, or static files in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Planeta Gatuno 3D multiplayer server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
