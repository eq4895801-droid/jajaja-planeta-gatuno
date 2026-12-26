import type { QuatTuple, Vec3Tuple } from './types';
import { createRng, getPlanet2SurfaceRadius, normalizeTuple } from './planetMath';

export type UnicornGender = 'male' | 'female';

export type UnicornCoatPattern =
  | 'solid'
  | 'dappled'
  | 'pinto'
  | 'roan'
  | 'appaloosa'
  | 'blaze_socks';

export type UnicornCoatTextureStyle =
  | 'velvet_short'
  | 'silk_satin'
  | 'coarse_wild'
  | 'wavy_plush'
  | 'frost_gloss'
  | 'pearled_fine';

export const UNICORN_PREGNANCY_MS = 24 * 60 * 60 * 1000; // Exact 1 real day (24 hours)
export const UNICORN_MATURITY_MS = 24 * 60 * 60 * 1000;  // Exact 24 real hours from birth to young adult
export const UNICORN_POST_BIRTH_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2h gentle rest before conceiving again
export const UNICORN_MALE_COOLDOWN_MS = 45 * 60 * 1000; // 45m natural courtship rest
export const UNICORN_TWIN_CHANCE = 0.22; // 22% chance of fraternal/similar twins!
export const UNICORN_MAX_HERD = 24;

// Facing hemisphere of Solis (facing Planeta Gatuno, where ships arrive!)
// PLANET2_CENTER = (1800, 980, 1350) -> normalized toward origin ≈ (-0.733, -0.399, -0.550)
export const SOLIS_HERD_CENTER_DIR: Vec3Tuple = normalizeTuple(-1800, -980, -1350);

export interface UnicornColors {
  coatPrimary: string;
  coatSecondary: string;
  coatDapple: string;
  manePrimary: string;
  maneSecondary: string;
  tailPrimary: string;
  tailSecondary: string;
  eyes: string;
  hornBase: string;
  hornTip: string;
  hooves: string;
  muzzle: string;
}

export interface UnicornMorphology {
  heightScale: number;     // 0.90 - 1.24 (males larger & taller)
  bodyLength: number;      // 0.92 - 1.16
  bodyGirth: number;       // 0.88 - 1.26 (males sturdier & more muscular)
  chestBreadth: number;    // 0.88 - 1.28
  neckLength: number;      // 0.90 - 1.18
  neckThickness: number;   // 0.84 - 1.28 (males crested thicker neck)
  neckArch: number;        // 0.82 - 1.26
  legLength: number;       // 0.90 - 1.16
  legThickness: number;    // 0.84 - 1.26
  headLength: number;      // 0.90 - 1.12
  headWidth: number;       // 0.86 - 1.18
  earLength: number;       // 0.88 - 1.18
  hornLength: number;      // 0.86 - 1.32 (males longer)
  hornThickness: number;   // 0.82 - 1.30 (males thicker)
  hornSpiralTurns: number; // 3.4 - 5.4
  maneVolume: number;      // 0.82 - 1.32
  tailVolume: number;      // 0.85 - 1.30
  fetlockFluff: number;    // 0.72 - 1.35
}

export interface UnicornVoiceDNA {
  basePitchHz: number;     // ~210 - 540 Hz (adult; foals pitch up automatically by age!)
  peakRatio: number;       // 1.35 - 1.82
  durationSec: number;     // 0.55 - 1.18
  vibratoHz: number;       // 5.2 - 9.4
  vibratoDepth: number;    // 0.014 - 0.036
  shimmerHz: number;       // crystalline harmonic overtone 1800 - 3400
  shimmerMix: number;      // 0.08 - 0.24
  breathiness: number;     // 0.06 - 0.18
  formantFreqHz: number;   // 820 - 1750
  contour: 'whinny' | 'nicker' | 'melodic' | 'soft_call';
}

export interface UnicornAnimDNA {
  strideTempo: number;      // 0.84 - 1.18
  strideHeight: number;     // 0.85 - 1.16
  neckCarriage: number;     // -0.10 - 0.14 rad
  headBobAmp: number;       // 0.75 - 1.25
  tailSwishSpeed: number;   // 1.1 - 2.6
  tailSwishAmp: number;     // 0.14 - 0.34
  earAlertness: number;     // 0.7 - 1.3
  blinkIntervalSec: number; // 2.8 - 6.2
  grazeHabit: number;       // 0.35 - 0.85
  pranceSpirit: number;     // 0.15 - 0.75
  phaseOffset: number;      // 0 - 2*PI
}

export interface UnicornDNA {
  seed: number;
  name: string;
  gender: UnicornGender;
  pattern: UnicornCoatPattern;
  coatTextureStyle?: UnicornCoatTextureStyle;
  patternSeed: number;
  colors: UnicornColors;
  morphology: UnicornMorphology;
  voice: UnicornVoiceDNA;
  animation: UnicornAnimDNA;
  motherId: string | null;
  fatherId: string | null;
  motherName?: string;
  fatherName?: string;
  generation: number;
  isTwin?: boolean;
  twinSiblingId?: string | null;
}

export interface UnicornPregnancyState {
  fatherId: string;
  fatherName: string;
  fatherDNA: UnicornDNA;
  conceivedAt: number;
  dueAt: number;
}

export type UnicornBehaviorState =
  | 'idle'
  | 'graze'
  | 'walk'
  | 'trot'
  | 'court'
  | 'follow_mom'
  | 'rest';

export interface UnicornNetState {
  id: string;
  dna: UnicornDNA;
  bornAt: number;
  isFounder: boolean;
  pos: Vec3Tuple;      // Local position on Solis unit sphere direction scaled by radius (world = PLANET2_CENTER + pos)
  dir: Vec3Tuple;      // Unit direction from Solis center
  yaw: number;         // Heading angle around local Solis up normal
  quat?: QuatTuple;
  speed: number;
  behavior: UnicornBehaviorState;
  targetDir: Vec3Tuple;
  behaviorTimer: number;
  pregnancy: UnicornPregnancyState | null;
  breedCooldownUntil: number;
  lastVoiceAt: number;
  offspringCount: number;
  riderId?: string | null;
}

export interface UnicornHudInfo {
  id: string;
  name: string;
  gender: UnicornGender;
  stage: 'Potrillo' | 'Potrilla' | 'Joven' | 'Adulto' | 'Adulta';
  growthPct: number; // 0..100
  isPregnant: boolean;
  pregnancyPct: number; // 0..100
  hoursUntilBirth: number;
  coatColor: string;
  maneColor: string;
  motherName?: string;
  fatherName?: string;
  isTwin?: boolean;
  offspringCount: number;
  generation: number;
  distanceM: number;
  riderId?: string | null;
  canMount: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [Number.isFinite(r) ? r : 180, Number.isFinite(g) ? g : 170, Number.isFinite(b) ? b : 165];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

function blendHex(a: string, b: string, t: number, jitter: number, rng: () => number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = lerp(ar, br, t) + (rng() - 0.5) * jitter * 2;
  const g = lerp(ag, bg, t) + (rng() - 0.5) * jitter * 2;
  const bl = lerp(ab, bb, t) + (rng() - 0.5) * jitter * 2;
  return rgbToHex(r, g, bl);
}

function blendNum(
  a: number,
  b: number,
  t: number,
  relJitter: number,
  minV: number,
  maxV: number,
  rng: () => number,
  decimals = 3,
): number {
  const base = lerp(a, b, t);
  const val = clamp(base + (rng() - 0.5) * 2 * relJitter * Math.max(0.05, Math.abs(base)), minV, maxV);
  return Number(val.toFixed(decimals));
}

export function getUnicornGrowthProgress(bornAt: number, isFounder: boolean, nowMs: number): number {
  if (isFounder) return 1.0;
  return clamp((nowMs - bornAt) / UNICORN_MATURITY_MS, 0, 1);
}

export function getUnicornVisualScale(growthProgress: number): number {
  // Newborn foal starts at 0.48× adult height & grows smoothly to 1.00× over 24 real hours
  const eased = Math.pow(clamp(growthProgress, 0, 1), 0.88);
  return 0.48 + 0.52 * eased;
}

export function isUnicornMature(u: Pick<UnicornNetState, 'bornAt' | 'isFounder'>, nowMs: number): boolean {
  return u.isFounder || nowMs - u.bornAt >= UNICORN_MATURITY_MS;
}

export function getUnicornPregnancyProgress(u: Pick<UnicornNetState, 'pregnancy'>, nowMs: number): number {
  if (!u.pregnancy) return 0;
  const total = Math.max(1, u.pregnancy.dueAt - u.pregnancy.conceivedAt);
  return clamp((nowMs - u.pregnancy.conceivedAt) / total, 0, 1);
}

const MALE_NAMES = [
  'Alba', 'Astro', 'Aurelio', 'Boreal', 'Cedro', 'Céfiro', 'Cobalto', 'Corcel',
  'Dante', 'Egeo', 'Ébano', 'Fénix', 'Gael', 'Helio', 'Índigo', 'Júpiter',
  'Liro', 'Lucero', 'Nadir', 'Nébulas', 'Nilo', 'Ónix', 'Orión', 'Pegaso',
  'Río', 'Rubí', 'Sátiro', 'Silvano', 'Solario', 'Tadeo', 'Titan', 'Valente',
  'Viento', 'Zafiro', 'Zenit', 'Zorro',
];

const FEMALE_NAMES = [
  'Aila', 'Alondra', 'Ámbar', 'Aura', 'Azucena', 'Bela', 'Calma', 'Celeste',
  'Cora', 'Dalia', 'Elba', 'Estela', 'Flora', 'Gala', 'Iris', 'Jazmín',
  'Lía', 'Lira', 'Lluvia', 'Lucía', 'Luna', 'Maia', 'Malva', 'Marea',
  'Miel', 'Nácar', 'Nieve', 'Nube', 'Opalina', 'Perla', 'Rosal', 'Seda',
  'Sirena', 'Sola', 'Tala', 'Vega', 'Violeta', 'Zaira',
];

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'á', 'é', 'í', 'ó', 'ú']);
const isVowel = (ch: string) => VOWELS.has(ch.toLowerCase());

function normalizeWord(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

function splitSyllablesSimple(word: string): string[] {
  const w = normalizeWord(word);
  if (w.length <= 3) return [w];
  const parts: string[] = [];
  let cur = '';
  for (let i = 0; i < w.length; i++) {
    cur += w[i];
    const next = w[i + 1];
    const next2 = w[i + 2];
    if (isVowel(w[i]) && next) {
      if (isVowel(next)) {
        // Keep natural diphthongs together (au, ei, ie, ia, io, eu, ua)
        continue;
      }
      if (next2 && isVowel(next2)) {
        parts.push(cur);
        cur = '';
      } else if (next2 && !isVowel(next2)) {
        // Split cleanly between consonant cluster (e.g. "se-len-a", "au-re-o", "ob-si-dia-no")
        if ((next === 'r' || next === 'l') && 'bcdfgpt'.includes(w[i + 2] || '')) {
          parts.push(cur);
          cur = '';
        } else {
          cur += next;
          i++;
          parts.push(cur);
          cur = '';
        }
      }
    }
  }
  if (cur) {
    if (parts.length > 0 && cur.length === 1 && !isVowel(cur)) {
      parts[parts.length - 1] += cur;
    } else {
      parts.push(cur);
    }
  }
  return parts.length > 0 ? parts : [w];
}

function smoothJoin(left: string, right: string): string {
  let a = left;
  let b = right;
  if (!a) return b;
  if (!b) return a;
  // Remove ugly repeated seam letter or harsh double vowel / double consonant clashes
  while (a.length > 2 && b.length > 1 && a[a.length - 1] === b[0]) {
    b = b.slice(1);
  }
  const aLast = a[a.length - 1];
  const bFirst = b[0] || '';
  if (aLast && bFirst && !isVowel(aLast) && !isVowel(bFirst)) {
    const okPairs = new Set(['lr', 'rl', 'ns', 'nd', 'nt', 'rn', 'rm', 'ld', 'br', 'cr', 'dr', 'fr', 'gr', 'pr', 'tr', 'bl', 'cl', 'fl', 'gl', 'pl', 'st', 'sc', 'sm', 'sn']);
    if (!okPairs.has(aLast + bFirst)) {
      // Insert soft bridging vowel 'e' or drop extra consonant for musical flow
      a += 'a';
    }
  }
  if (aLast && bFirst && isVowel(aLast) && isVowel(bFirst) && aLast === bFirst) {
    b = b.slice(1);
  }
  // Collapse any awkward 3-consonant run in the middle
  const joined = (a + b).replace(/([bcdfghjklmnpqrstvwxyz])\1\1+/g, '$1');
  return joined;
}

function polishGenderEnding(raw: string, gender: UnicornGender, variantIdx: number): string {
  let w = raw.replace(/[^a-z]/g, '');
  if (w.length > 8) w = w.slice(0, 8);
  const last = w[w.length - 1] || '';
  const femEnds = ['a', 'ela', 'ina', 'isa', 'ia', 'ara', 'ena'];
  const maleEnds = ['o', 'el', 'aro', 'ano', 'io', 'en', 'or'];
  if (variantIdx > 0) {
    const pool = gender === 'female' ? femEnds : maleEnds;
    const base = w.replace(/[aeiou]+$/, '');
    const stem = base.length >= 4 ? base.slice(0, 5) : base;
    w = smoothJoin(stem, pool[variantIdx % pool.length]);
  } else if (gender === 'female' && !['a', 'e', 'i'].includes(last)) {
    if (last === 'o' || last === 'u') w = w.slice(0, -1) + 'a';
    else w += 'a';
  } else if (gender === 'male' && last === 'a' && w.length >= 5) {
    w = w.slice(0, -1) + 'o';
  }
  // Prevent overly short or repetitive endings
  if (w.length < 4) w += gender === 'female' ? 'la' : 'ro';
  if (w.length > 9) w = w.slice(0, 9);
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/**
 * Generates a graceful, pronounceable, strictly unique blend of BOTH parents' names
 * (never ugly consonant clumps, never repeated anywhere in the herd!).
 */
export function blendUnicornParentNames(
  motherName: string,
  fatherName: string,
  gender: UnicornGender,
  usedNames: Set<string>,
  seed: number,
): string {
  const mSyl = splitSyllablesSimple(motherName);
  const fSyl = splitSyllablesSimple(fatherName);
  const mClean = normalizeWord(motherName);
  const fClean = normalizeWord(fatherName);

  const rawCandidates: string[] = [
    smoothJoin(mSyl[0] + (mSyl[1] ? mSyl[1].slice(0, 2) : ''), fSyl[fSyl.length - 1]),
    smoothJoin(fSyl[0] + (fSyl[1] ? fSyl[1].slice(0, 2) : ''), mSyl[mSyl.length - 1]),
    smoothJoin(mClean.slice(0, Math.min(4, Math.max(2, Math.ceil(mClean.length * 0.5)))), fClean.slice(Math.floor(fClean.length * 0.45))),
    smoothJoin(fClean.slice(0, Math.min(4, Math.max(2, Math.ceil(fClean.length * 0.5)))), mClean.slice(Math.floor(mClean.length * 0.45))),
    smoothJoin(mSyl[0], fSyl.slice(-Math.min(2, fSyl.length)).join('')),
    smoothJoin(fSyl[0], mSyl.slice(-Math.min(2, mSyl.length)).join('')),
    smoothJoin(mSyl[0] + (fSyl[0] || ''), (mSyl[mSyl.length - 1] || '')),
    smoothJoin(fSyl[0] + (mSyl[0] || ''), (fSyl[fSyl.length - 1] || '')),
  ];

  // Rotate starting candidate deterministically by seed so siblings pick distinct blends
  const rng = createRng(seed ^ 0x7a2b51);
  const start = Math.floor(rng() * rawCandidates.length);
  const mLow = motherName.trim().toLowerCase();
  const fLow = fatherName.trim().toLowerCase();

  for (let pass = 0; pass < 6; pass++) {
    for (let offset = 0; offset < rawCandidates.length; offset++) {
      const idx = (start + offset) % rawCandidates.length;
      const cand = polishGenderEnding(rawCandidates[idx], gender, pass);
      const low = cand.toLowerCase();
      if (cand.length >= 4 && !usedNames.has(low) && low !== mLow && low !== fLow) {
        return cand;
      }
    }
  }

  // Fallback musical suffix guarantees 100% uniqueness even after many generations
  const basePool = rawCandidates.map((c) => polishGenderEnding(c, gender, 0));
  const base = basePool[start % basePool.length];
  const poeticTags = ['Sol', 'Luz', 'Mar', 'Flor', 'Nub', 'Vey', 'Dor', 'Bel', 'Lis', 'Val'];
  for (let i = 0; i < poeticTags.length * 9; i++) {
    const tag = poeticTags[i % poeticTags.length];
    const extra = i >= poeticTags.length ? String(Math.floor(i / poeticTags.length) + 1) : '';
    const candidate = `${base}${tag}${extra}`;
    if (!usedNames.has(candidate.toLowerCase())) return candidate;
  }
  return `${base}${seed % 9999}`;
}

export function pickUniqueUnicornName(gender: UnicornGender, usedNames: Set<string>, seed: number): string {
  const pool = gender === 'male' ? MALE_NAMES : FEMALE_NAMES;
  const rng = createRng(seed ^ 0x9e3779b9);
  for (let i = 0; i < pool.length * 2; i++) {
    const candidate = pool[Math.floor(rng() * pool.length)];
    if (!usedNames.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  const base = pool[Math.floor(rng() * pool.length)];
  for (let n = 2; n < 99; n++) {
    const candidate = `${base} ${n}`;
    if (!usedNames.has(candidate.toLowerCase())) return candidate;
  }
  return `${base}-${seed % 999}`;
}

export function getSolisTangentPoint(centerDir: Vec3Tuple, rightOffset: number, fwdOffset: number): { dir: Vec3Tuple; pos: Vec3Tuple } {
  const up = normalizeTuple(centerDir.x, centerDir.y, centerDir.z);
  const ref = Math.abs(up.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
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
  // Project tangent arc onto Solis (radius = 420)
  const invR = 1 / 420;
  const dir = normalizeTuple(
    up.x + (ex * rightOffset + nx * fwdOffset) * invR,
    up.y + (ey * rightOffset + ny * fwdOffset) * invR,
    up.z + (ez * rightOffset + nz * fwdOffset) * invR,
  );
  const r = getPlanet2SurfaceRadius(dir.x, dir.y, dir.z);
  return { dir, pos: { x: dir.x * r, y: dir.y * r, z: dir.z * r } };
}

/**
 * The 6 founding unicorns of Solis: 3 distinct larger/sturdier males & 3 sleek graceful females.
 */
export function createFoundingUnicorns(nowMs: number): UnicornNetState[] {
  const founders: Array<{
    id: string;
    dna: UnicornDNA;
    offX: number;
    offZ: number;
    yaw: number;
  }> = [
    // === 3 MALES (broader chest, crested muscular neck, taller, longer thicker horn) ===
    {
      id: 'uni_founder_m1',
      offX: -14,
      offZ: -6,
      yaw: 0.4,
      dna: {
        seed: 101101,
        name: 'Caelum',
        gender: 'male',
        pattern: 'dappled',
        coatTextureStyle: 'silk_satin',
        patternSeed: 4109,
        colors: {
          coatPrimary: '#c9cfd8',
          coatSecondary: '#eef1f6',
          coatDapple: '#8c96a8',
          manePrimary: '#2c3d5e',
          maneSecondary: '#6682b0',
          tailPrimary: '#283652',
          tailSecondary: '#5b76a3',
          eyes: '#3a78c2',
          hornBase: '#dce3f0',
          hornTip: '#f8fbff',
          hooves: '#2d323b',
          muzzle: '#6d7380',
        },
        morphology: {
          heightScale: 1.16,
          bodyLength: 1.10,
          bodyGirth: 1.16,
          chestBreadth: 1.20,
          neckLength: 1.08,
          neckThickness: 1.20,
          neckArch: 1.18,
          legLength: 1.08,
          legThickness: 1.16,
          headLength: 1.05,
          headWidth: 1.10,
          earLength: 0.98,
          hornLength: 1.24,
          hornThickness: 1.22,
          hornSpiralTurns: 4.8,
          maneVolume: 1.22,
          tailVolume: 1.18,
          fetlockFluff: 1.24,
        },
        voice: {
          basePitchHz: 242,
          peakRatio: 1.56,
          durationSec: 0.96,
          vibratoHz: 6.4,
          vibratoDepth: 0.022,
          shimmerHz: 2250,
          shimmerMix: 0.14,
          breathiness: 0.11,
          formantFreqHz: 940,
          contour: 'whinny',
        },
        animation: {
          strideTempo: 0.92,
          strideHeight: 1.08,
          neckCarriage: 0.08,
          headBobAmp: 0.95,
          tailSwishSpeed: 1.4,
          tailSwishAmp: 0.22,
          earAlertness: 1.12,
          blinkIntervalSec: 4.4,
          grazeHabit: 0.45,
          pranceSpirit: 0.62,
          phaseOffset: 0.3,
        },
        motherId: null,
        fatherId: null,
        generation: 0,
      },
    },
    {
      id: 'uni_founder_m2',
      offX: 12,
      offZ: -12,
      yaw: -1.1,
      dna: {
        seed: 202202,
        name: 'Aureo',
        gender: 'male',
        pattern: 'blaze_socks',
        coatTextureStyle: 'velvet_short',
        patternSeed: 8821,
        colors: {
          coatPrimary: '#c99b56',
          coatSecondary: '#f2dfbc',
          coatDapple: '#a87b3e',
          manePrimary: '#e6d3ad',
          maneSecondary: '#fff4dc',
          tailPrimary: '#e0caa0',
          tailSecondary: '#fbf0d8',
          eyes: '#b57b28',
          hornBase: '#e8d4ab',
          hornTip: '#fff8e8',
          hooves: '#4f3d28',
          muzzle: '#8a6845',
        },
        morphology: {
          heightScale: 1.11,
          bodyLength: 1.06,
          bodyGirth: 1.11,
          chestBreadth: 1.14,
          neckLength: 1.03,
          neckThickness: 1.14,
          neckArch: 1.08,
          legLength: 1.06,
          legThickness: 1.11,
          headLength: 1.02,
          headWidth: 1.06,
          earLength: 1.03,
          hornLength: 1.14,
          hornThickness: 1.14,
          hornSpiralTurns: 4.2,
          maneVolume: 1.10,
          tailVolume: 1.12,
          fetlockFluff: 0.98,
        },
        voice: {
          basePitchHz: 274,
          peakRatio: 1.48,
          durationSec: 0.88,
          vibratoHz: 7.2,
          vibratoDepth: 0.020,
          shimmerHz: 2680,
          shimmerMix: 0.17,
          breathiness: 0.09,
          formantFreqHz: 1120,
          contour: 'melodic',
        },
        animation: {
          strideTempo: 1.03,
          strideHeight: 1.02,
          neckCarriage: 0.04,
          headBobAmp: 1.05,
          tailSwishSpeed: 1.85,
          tailSwishAmp: 0.25,
          earAlertness: 1.02,
          blinkIntervalSec: 3.6,
          grazeHabit: 0.56,
          pranceSpirit: 0.54,
          phaseOffset: 1.9,
        },
        motherId: null,
        fatherId: null,
        generation: 0,
      },
    },
    {
      id: 'uni_founder_m3',
      offX: 2,
      offZ: 18,
      yaw: 2.3,
      dna: {
        seed: 303303,
        name: 'Obsidiano',
        gender: 'male',
        pattern: 'roan',
        coatTextureStyle: 'coarse_wild',
        patternSeed: 5517,
        colors: {
          coatPrimary: '#523a32',
          coatSecondary: '#856254',
          coatDapple: '#382520',
          manePrimary: '#241816',
          maneSecondary: '#6b3e2e',
          tailPrimary: '#1f1514',
          tailSecondary: '#593326',
          eyes: '#c27a34',
          hornBase: '#9c8370',
          hornTip: '#f0dfd1',
          hooves: '#1e1917',
          muzzle: '#362622',
        },
        morphology: {
          heightScale: 1.20,
          bodyLength: 1.13,
          bodyGirth: 1.22,
          chestBreadth: 1.24,
          neckLength: 1.00,
          neckThickness: 1.26,
          neckArch: 1.22,
          legLength: 1.04,
          legThickness: 1.22,
          headLength: 1.07,
          headWidth: 1.14,
          earLength: 0.94,
          hornLength: 1.28,
          hornThickness: 1.26,
          hornSpiralTurns: 5.1,
          maneVolume: 1.28,
          tailVolume: 1.22,
          fetlockFluff: 1.32,
        },
        voice: {
          basePitchHz: 215,
          peakRatio: 1.42,
          durationSec: 1.04,
          vibratoHz: 5.6,
          vibratoDepth: 0.025,
          shimmerHz: 1940,
          shimmerMix: 0.11,
          breathiness: 0.15,
          formantFreqHz: 840,
          contour: 'whinny',
        },
        animation: {
          strideTempo: 0.87,
          strideHeight: 1.12,
          neckCarriage: 0.11,
          headBobAmp: 0.84,
          tailSwishSpeed: 1.22,
          tailSwishAmp: 0.19,
          earAlertness: 0.92,
          blinkIntervalSec: 5.1,
          grazeHabit: 0.42,
          pranceSpirit: 0.68,
          phaseOffset: 3.7,
        },
        motherId: null,
        fatherId: null,
        generation: 0,
      },
    },

    // === 3 FEMALES (sleeker build, arched refined neck, delicate muzzle & horn) ===
    {
      id: 'uni_founder_f1',
      offX: -8,
      offZ: 7,
      yaw: 0.9,
      dna: {
        seed: 404404,
        name: 'Selena',
        gender: 'female',
        pattern: 'solid',
        coatTextureStyle: 'pearled_fine',
        patternSeed: 2293,
        colors: {
          coatPrimary: '#f2e8e4',
          coatSecondary: '#fffaf7',
          coatDapple: '#e0cfd0',
          manePrimary: '#d9a3b3',
          maneSecondary: '#f5dbe3',
          tailPrimary: '#d198aa',
          tailSecondary: '#f7e1e8',
          eyes: '#7c6dc4',
          hornBase: '#ebd7de',
          hornTip: '#fff8fb',
          hooves: '#6e5e62',
          muzzle: '#cbb2b0',
        },
        morphology: {
          heightScale: 0.98,
          bodyLength: 1.02,
          bodyGirth: 0.92,
          chestBreadth: 0.90,
          neckLength: 1.11,
          neckThickness: 0.88,
          neckArch: 1.06,
          legLength: 1.08,
          legThickness: 0.86,
          headLength: 0.96,
          headWidth: 0.89,
          earLength: 1.06,
          hornLength: 0.96,
          hornThickness: 0.86,
          hornSpiralTurns: 4.5,
          maneVolume: 1.04,
          tailVolume: 1.08,
          fetlockFluff: 0.86,
        },
        voice: {
          basePitchHz: 428,
          peakRatio: 1.62,
          durationSec: 0.78,
          vibratoHz: 7.8,
          vibratoDepth: 0.024,
          shimmerHz: 3120,
          shimmerMix: 0.22,
          breathiness: 0.07,
          formantFreqHz: 1560,
          contour: 'melodic',
        },
        animation: {
          strideTempo: 1.08,
          strideHeight: 0.96,
          neckCarriage: 0.06,
          headBobAmp: 1.06,
          tailSwishSpeed: 2.05,
          tailSwishAmp: 0.26,
          earAlertness: 1.22,
          blinkIntervalSec: 3.3,
          grazeHabit: 0.62,
          pranceSpirit: 0.36,
          phaseOffset: 1.1,
        },
        motherId: null,
        fatherId: null,
        generation: 0,
      },
    },
    {
      id: 'uni_founder_f2',
      offX: 16,
      offZ: 5,
      yaw: -2.0,
      dna: {
        seed: 505505,
        name: 'Brisa',
        gender: 'female',
        pattern: 'appaloosa',
        coatTextureStyle: 'frost_gloss',
        patternSeed: 6733,
        colors: {
          coatPrimary: '#a69fb5',
          coatSecondary: '#e6e1f0',
          coatDapple: '#736b8a',
          manePrimary: '#5e5078',
          maneSecondary: '#b2a3cc',
          tailPrimary: '#54476e',
          tailSecondary: '#a798c4',
          eyes: '#3da39c',
          hornBase: '#cbc5db',
          hornTip: '#f5f2fc',
          hooves: '#3a3445',
          muzzle: '#756e82',
        },
        morphology: {
          heightScale: 0.95,
          bodyLength: 0.98,
          bodyGirth: 0.90,
          chestBreadth: 0.89,
          neckLength: 1.07,
          neckThickness: 0.86,
          neckArch: 0.98,
          legLength: 1.10,
          legThickness: 0.84,
          headLength: 0.95,
          headWidth: 0.87,
          earLength: 1.10,
          hornLength: 0.94,
          hornThickness: 0.84,
          hornSpiralTurns: 4.1,
          maneVolume: 0.95,
          tailVolume: 1.02,
          fetlockFluff: 0.80,
        },
        voice: {
          basePitchHz: 468,
          peakRatio: 1.54,
          durationSec: 0.72,
          vibratoHz: 8.4,
          vibratoDepth: 0.019,
          shimmerHz: 2940,
          shimmerMix: 0.20,
          breathiness: 0.08,
          formantFreqHz: 1460,
          contour: 'soft_call',
        },
        animation: {
          strideTempo: 1.14,
          strideHeight: 0.92,
          neckCarriage: -0.02,
          headBobAmp: 1.14,
          tailSwishSpeed: 2.35,
          tailSwishAmp: 0.29,
          earAlertness: 1.28,
          blinkIntervalSec: 3.0,
          grazeHabit: 0.68,
          pranceSpirit: 0.44,
          phaseOffset: 4.4,
        },
        motherId: null,
        fatherId: null,
        generation: 0,
      },
    },
    {
      id: 'uni_founder_f3',
      offX: -3,
      offZ: -17,
      yaw: 1.6,
      dna: {
        seed: 606606,
        name: 'Canela',
        gender: 'female',
        pattern: 'pinto',
        coatTextureStyle: 'wavy_plush',
        patternSeed: 9171,
        colors: {
          coatPrimary: '#b57b52',
          coatSecondary: '#f2e4d3',
          coatDapple: '#8c5a38',
          manePrimary: '#7d4a2c',
          maneSecondary: '#deb992',
          tailPrimary: '#734227',
          tailSecondary: '#d9b186',
          eyes: '#5ca363',
          hornBase: '#e3ccb2',
          hornTip: '#fff7eb',
          hooves: '#453124',
          muzzle: '#8a5d42',
        },
        morphology: {
          heightScale: 1.01,
          bodyLength: 1.04,
          bodyGirth: 0.95,
          chestBreadth: 0.93,
          neckLength: 1.05,
          neckThickness: 0.92,
          neckArch: 1.02,
          legLength: 1.04,
          legThickness: 0.90,
          headLength: 0.98,
          headWidth: 0.92,
          earLength: 1.02,
          hornLength: 1.00,
          hornThickness: 0.90,
          hornSpiralTurns: 3.9,
          maneVolume: 1.12,
          tailVolume: 1.10,
          fetlockFluff: 1.04,
        },
        voice: {
          basePitchHz: 392,
          peakRatio: 1.50,
          durationSec: 0.84,
          vibratoHz: 6.9,
          vibratoDepth: 0.021,
          shimmerHz: 2560,
          shimmerMix: 0.16,
          breathiness: 0.10,
          formantFreqHz: 1320,
          contour: 'nicker',
        },
        animation: {
          strideTempo: 1.00,
          strideHeight: 0.98,
          neckCarriage: 0.03,
          headBobAmp: 1.00,
          tailSwishSpeed: 1.72,
          tailSwishAmp: 0.24,
          earAlertness: 1.08,
          blinkIntervalSec: 4.1,
          grazeHabit: 0.72,
          pranceSpirit: 0.28,
          phaseOffset: 2.8,
        },
        motherId: null,
        fatherId: null,
        generation: 0,
      },
    },
  ];

  return founders.map((f) => {
    const pt = getSolisTangentPoint(SOLIS_HERD_CENTER_DIR, f.offX, f.offZ);
    const tgt = getSolisTangentPoint(SOLIS_HERD_CENTER_DIR, f.offX + Math.sin(f.yaw) * 14, f.offZ + Math.cos(f.yaw) * 14);
    return {
      id: f.id,
      dna: f.dna,
      bornAt: nowMs - UNICORN_MATURITY_MS * 3, // Full mature adults
      isFounder: true,
      pos: pt.pos,
      dir: pt.dir,
      yaw: f.yaw,
      speed: 0,
      behavior: f.dna.gender === 'female' ? 'graze' : 'idle',
      targetDir: tgt.dir,
      behaviorTimer: 4 + (f.dna.seed % 7),
      pregnancy: null,
      breedCooldownUntil: nowMs + 60_000 + (f.dna.seed % 120_000), // First gentle courtship begins naturally soon after boot!
      lastVoiceAt: 0,
      offspringCount: 0,
    };
  });
}

/**
 * Creates a unique offspring blending 50/50 traits of mother + father with subtle sibling variation
 * so full siblings & twins share a clear family resemblance yet are NEVER identical.
 */
export function breedUnicornDNA(
  mother: UnicornDNA,
  father: UnicornDNA,
  gender: UnicornGender,
  usedNames: Set<string>,
  seed: number,
  isTwin = false,
): UnicornDNA {
  const rng = createRng(seed);
  const name = blendUnicornParentNames(mother.name, father.name, gender, usedNames, seed);

  // Per-channel 50/50 mix slightly biased around 0.5 so siblings share family blend yet stay distinct
  const mix = () => clamp(0.5 + (rng() - 0.5) * 0.32, 0.25, 0.75);
  const isMale = gender === 'male';

  const pattern: UnicornCoatPattern = rng() < 0.5 ? mother.pattern : father.pattern;
  const texStyles: UnicornCoatTextureStyle[] = [
    'velvet_short',
    'silk_satin',
    'coarse_wild',
    'wavy_plush',
    'frost_gloss',
    'pearled_fine',
  ];
  const momStyle = mother.coatTextureStyle || 'silk_satin';
  const dadStyle = father.coatTextureStyle || 'velvet_short';
  const coatTextureStyle: UnicornCoatTextureStyle =
    rng() < 0.42 ? momStyle : rng() < 0.84 ? dadStyle : texStyles[Math.floor(rng() * texStyles.length)];
  const patternSeed = Math.floor(rng() * 999999) + 1;

  const colors: UnicornColors = {
    coatPrimary: blendHex(mother.colors.coatPrimary, father.colors.coatPrimary, mix(), 14, rng),
    coatSecondary: blendHex(mother.colors.coatSecondary, father.colors.coatSecondary, mix(), 12, rng),
    coatDapple: blendHex(mother.colors.coatDapple, father.colors.coatDapple, mix(), 14, rng),
    manePrimary: blendHex(mother.colors.manePrimary, father.colors.manePrimary, mix(), 16, rng),
    maneSecondary: blendHex(mother.colors.maneSecondary, father.colors.maneSecondary, mix(), 16, rng),
    tailPrimary: blendHex(mother.colors.tailPrimary, father.colors.tailPrimary, mix(), 16, rng),
    tailSecondary: blendHex(mother.colors.tailSecondary, father.colors.tailSecondary, mix(), 16, rng),
    eyes: blendHex(mother.colors.eyes, father.colors.eyes, rng() < 0.5 ? 0.25 + rng() * 0.2 : 0.55 + rng() * 0.2, 18, rng),
    hornBase: blendHex(mother.colors.hornBase, father.colors.hornBase, mix(), 10, rng),
    hornTip: blendHex(mother.colors.hornTip, father.colors.hornTip, mix(), 8, rng),
    hooves: blendHex(mother.colors.hooves, father.colors.hooves, mix(), 10, rng),
    muzzle: blendHex(mother.colors.muzzle, father.colors.muzzle, mix(), 10, rng),
  };

  // Sexual dimorphism layered gently onto the 50/50 parental average
  const sizeDim = isMale ? 1.07 : 0.94;
  const bulkDim = isMale ? 1.11 : 0.90;
  const hornDim = isMale ? 1.10 : 0.92;

  const mm = mother.morphology;
  const fm = father.morphology;
  const morphology: UnicornMorphology = {
    heightScale: clamp(blendNum(mm.heightScale, fm.heightScale, 0.5, 0.045, 0.88, 1.24, rng) * sizeDim, 0.90, 1.24),
    bodyLength: blendNum(mm.bodyLength, fm.bodyLength, 0.5, 0.04, 0.92, 1.16, rng),
    bodyGirth: clamp(blendNum(mm.bodyGirth, fm.bodyGirth, 0.5, 0.045, 0.86, 1.26, rng) * bulkDim, 0.88, 1.26),
    chestBreadth: clamp(blendNum(mm.chestBreadth, fm.chestBreadth, 0.5, 0.045, 0.86, 1.28, rng) * bulkDim, 0.88, 1.28),
    neckLength: blendNum(mm.neckLength, fm.neckLength, 0.5, 0.045, 0.90, 1.18, rng),
    neckThickness: clamp(blendNum(mm.neckThickness, fm.neckThickness, 0.5, 0.045, 0.82, 1.28, rng) * bulkDim, 0.84, 1.28),
    neckArch: blendNum(mm.neckArch, fm.neckArch, 0.5, 0.05, 0.82, 1.26, rng),
    legLength: blendNum(mm.legLength, fm.legLength, 0.5, 0.04, 0.90, 1.16, rng),
    legThickness: clamp(blendNum(mm.legThickness, fm.legThickness, 0.5, 0.04, 0.82, 1.26, rng) * (isMale ? 1.08 : 0.92), 0.84, 1.26),
    headLength: blendNum(mm.headLength, fm.headLength, 0.5, 0.035, 0.90, 1.12, rng),
    headWidth: clamp(blendNum(mm.headWidth, fm.headWidth, 0.5, 0.04, 0.84, 1.18, rng) * (isMale ? 1.06 : 0.94), 0.86, 1.18),
    earLength: blendNum(mm.earLength, fm.earLength, 0.5, 0.05, 0.88, 1.18, rng),
    hornLength: clamp(blendNum(mm.hornLength, fm.hornLength, 0.5, 0.05, 0.84, 1.32, rng) * hornDim, 0.86, 1.32),
    hornThickness: clamp(blendNum(mm.hornThickness, fm.hornThickness, 0.5, 0.05, 0.80, 1.30, rng) * hornDim, 0.82, 1.30),
    hornSpiralTurns: blendNum(mm.hornSpiralTurns, fm.hornSpiralTurns, 0.5, 0.07, 3.4, 5.4, rng, 2),
    maneVolume: blendNum(mm.maneVolume, fm.maneVolume, 0.5, 0.06, 0.82, 1.32, rng),
    tailVolume: blendNum(mm.tailVolume, fm.tailVolume, 0.5, 0.06, 0.85, 1.30, rng),
    fetlockFluff: blendNum(mm.fetlockFluff, fm.fetlockFluff, 0.5, 0.08, 0.72, 1.35, rng),
  };

  // Blend voice DNA 50/50 (with male/female natural register offset)
  const mv = mother.voice;
  const fv = father.voice;
  const voiceReg = isMale ? 0.82 : 1.14;
  const voice: UnicornVoiceDNA = {
    basePitchHz: clamp(blendNum(mv.basePitchHz, fv.basePitchHz, mix(), 0.06, 200, 560, rng, 1) * voiceReg, 205, 550),
    peakRatio: blendNum(mv.peakRatio, fv.peakRatio, mix(), 0.05, 1.35, 1.82, rng, 3),
    durationSec: blendNum(mv.durationSec, fv.durationSec, mix(), 0.07, 0.55, 1.18, rng, 3),
    vibratoHz: blendNum(mv.vibratoHz, fv.vibratoHz, mix(), 0.08, 5.2, 9.4, rng, 2),
    vibratoDepth: blendNum(mv.vibratoDepth, fv.vibratoDepth, mix(), 0.08, 0.014, 0.036, rng, 4),
    shimmerHz: blendNum(mv.shimmerHz, fv.shimmerHz, mix(), 0.06, 1800, 3400, rng, 1),
    shimmerMix: blendNum(mv.shimmerMix, fv.shimmerMix, mix(), 0.1, 0.08, 0.24, rng, 3),
    breathiness: blendNum(mv.breathiness, fv.breathiness, mix(), 0.1, 0.06, 0.18, rng, 3),
    formantFreqHz: clamp(blendNum(mv.formantFreqHz, fv.formantFreqHz, mix(), 0.06, 780, 1780, rng, 1) * (isMale ? 0.9 : 1.08), 800, 1780),
    contour: rng() < 0.5 ? mv.contour : fv.contour,
  };

  // Blend animations 50/50 into one seamless unique personality
  const ma = mother.animation;
  const fa = father.animation;
  const animation: UnicornAnimDNA = {
    strideTempo: blendNum(ma.strideTempo, fa.strideTempo, mix(), 0.05, 0.84, 1.18, rng, 3),
    strideHeight: blendNum(ma.strideHeight, fa.strideHeight, mix(), 0.05, 0.85, 1.16, rng, 3),
    neckCarriage: Number(clamp(lerp(ma.neckCarriage, fa.neckCarriage, mix()) + (rng() - 0.5) * 0.04, -0.10, 0.14).toFixed(3)),
    headBobAmp: blendNum(ma.headBobAmp, fa.headBobAmp, mix(), 0.06, 0.75, 1.25, rng, 3),
    tailSwishSpeed: blendNum(ma.tailSwishSpeed, fa.tailSwishSpeed, mix(), 0.08, 1.1, 2.6, rng, 2),
    tailSwishAmp: blendNum(ma.tailSwishAmp, fa.tailSwishAmp, mix(), 0.08, 0.14, 0.34, rng, 3),
    earAlertness: blendNum(ma.earAlertness, fa.earAlertness, mix(), 0.07, 0.7, 1.3, rng, 3),
    blinkIntervalSec: blendNum(ma.blinkIntervalSec, fa.blinkIntervalSec, mix(), 0.09, 2.8, 6.2, rng, 2),
    grazeHabit: blendNum(ma.grazeHabit, fa.grazeHabit, mix(), 0.08, 0.35, 0.85, rng, 3),
    pranceSpirit: blendNum(ma.pranceSpirit, fa.pranceSpirit, mix(), 0.10, 0.15, 0.75, rng, 3),
    phaseOffset: Number((rng() * Math.PI * 2).toFixed(3)),
  };

  return {
    seed,
    name,
    gender,
    pattern,
    coatTextureStyle,
    patternSeed,
    colors,
    morphology,
    voice,
    animation,
    motherId: null, // populated by caller
    fatherId: null, // populated by caller
    motherName: mother.name,
    fatherName: father.name,
    generation: Math.max(mother.generation, father.generation) + 1,
    isTwin,
  };
}
