import type { CatGender, CatDNA, CatMorphology, CatTailStyle } from './types.ts';
import { createRng } from './planetMath.ts';

// 4 graceful, balanced full-tail silhouettes for FUTURE cats (never stubby or imperfect)
const FUTURE_TAIL_STYLES: CatTailStyle[] = [
  'long_whip',
  'plume',
  'curled_sabre',
  'slender_tuft',
];

// Invented, melodic, non-common FEMININE cat names (ZERO fruits, food, or everyday objects)
export const FEMALE_CAT_NAME_ROOTS: readonly string[] = [
  'Aelyra', 'Althea', 'Amarys', 'Arwenya', 'Belisra', 'Berenis', 'Caelia', 'Calista',
  'Celina', 'Clyra', 'Daelira', 'Elira', 'Elowen', 'Evania', 'Faelina', 'Feyla',
  'Illyria', 'Ilyssa', 'Iselda', 'Kaelira', 'Kyrala', 'Liyana', 'Lunaria', 'Lyssara',
  'Marisra', 'Melisra', 'Mireya', 'Myraia', 'Naelira', 'Nerya', 'Noralis', 'Nyvara',
  'Oriana', 'Orlia', 'Phaedra', 'Raelis', 'Saphira', 'Seraphira', 'Sereny', 'Solene',
  'Soreya', 'Sylvara', 'Talena', 'Talyra', 'Tovaria', 'Vaelis', 'Veloria', 'Vespera',
  'Virelia', 'Xylia', 'Yavira', 'Ysora', 'Zayna', 'Zelena', 'Zephira', 'Zirya',
  'Aurelia', 'Liraea', 'Vayara', 'Selmya', 'Thalora', 'Nysara', 'Erylia', 'Calyra',
];

export const FEMALE_CAT_NAME_EPITHETS: readonly string[] = [
  'Vael', 'Nysa', 'Lyra', 'Sera', 'Mira', 'Orla', 'Zera', 'Tala',
  'Ayla', 'Feya', 'Kira', 'Vera', 'Nora', 'Elia', 'Sora', 'Reya',
  'Yala', 'Zaya', 'Daya', 'Leya', 'Mena', 'Tara', 'Vala', 'Olia',
];

// Invented, melodic, non-common MASCULINE cat names (ZERO fruits, food, or everyday objects)
export const MALE_CAT_NAME_ROOTS: readonly string[] = [
  'Alden', 'Arven', 'Aurelius', 'Bastian', 'Bramor', 'Caelum', 'Caspian', 'Corvin',
  'Cyrus', 'Daelen', 'Dorian', 'Draven', 'Eamon', 'Elior', 'Eryx', 'Faelor',
  'Fenris', 'Gaelor', 'Galen', 'Hector', 'Ilian', 'Isandro', 'Jorik', 'Kaelen',
  'Kovian', 'Kyrion', 'Leander', 'Lorian', 'Lucan', 'Lyric', 'Maelor', 'Myron',
  'Navier', 'Nereo', 'Nythor', 'Orfeo', 'Orien', 'Oskar', 'Pelion', 'Quinlan',
  'Raelor', 'Riven', 'Ronan', 'Soren', 'Sylar', 'Talion', 'Tarek', 'Theron',
  'Torian', 'Ulric', 'Vaelor', 'Valen', 'Varian', 'Veylan', 'Xander', 'Yorien',
  'Zarek', 'Zayden', 'Zephyr', 'Zorion', 'Kaelor', 'Drevor', 'Solen', 'Raelen',
];

export const MALE_CAT_NAME_EPITHETS: readonly string[] = [
  'Vael', 'Orin', 'Kael', 'Riven', 'Thor', 'Zor', 'Mael', 'Dren',
  'Lyre', 'Sorn', 'Varn', 'Elor', 'Fael', 'Kyr', 'Nyr', 'Tarn',
  'Oren', 'Bram', 'Cal', 'Dar', 'Gael', 'Jor', 'Luc', 'Val',
];

/**
 * Picks a unique invented name matching the cat's gender without ever repeating names in `usedNames`.
 */
export function pickUniqueGenderedName(
  gender: CatGender,
  usedNames: Set<string>,
  seed: number,
): string {
  const rng = createRng((seed ^ (gender === 'male' ? 0x51f15e : 0xa3c92b)) >>> 0);
  const roots = gender === 'male' ? MALE_CAT_NAME_ROOTS : FEMALE_CAT_NAME_ROOTS;
  const epithets = gender === 'male' ? MALE_CAT_NAME_EPITHETS : FEMALE_CAT_NAME_EPITHETS;

  // Try unused single root names first (shuffled start for natural variety)
  const startRoot = Math.floor(rng() * roots.length);
  for (let i = 0; i < roots.length; i++) {
    const candidate = roots[(startRoot + i) % roots.length];
    if (!usedNames.has(candidate)) return candidate;
  }

  // Fallback: combine root + short invented epithet (always <= 18 chars, no numbers)
  const startEp = Math.floor(rng() * epithets.length);
  for (let i = 0; i < roots.length; i++) {
    const root = roots[(startRoot + i) % roots.length];
    for (let j = 0; j < epithets.length; j++) {
      const ep = epithets[(startEp + j) % epithets.length];
      if (ep === root) continue;
      const candidate = `${root} ${ep}`.slice(0, 18).trim();
      if (!usedNames.has(candidate)) return candidate;
    }
  }

  // Ultra-rare collision fallback: invented root pair
  for (let i = 0; i < roots.length; i++) {
    const r1 = roots[(startRoot + i) % roots.length];
    const r2 = roots[(startRoot + i * 7 + 3) % roots.length];
    if (r1 === r2) continue;
    const candidate = `${r1}-${r2}`.slice(0, 18);
    if (!usedNames.has(candidate)) return candidate;
  }

  return roots[startRoot];
}

function lerp(min: number, max: number, t: number): number {
  return min + (max - min) * t;
}

/**
 * Generates a harmonious, sleek, stylized CatMorphology for FUTURE cats.
 * Strictly avoids bulky/thick silhouettes or short necks — every cat stays graceful and poised.
 */
export function generateCatMorphology(seed: number): CatMorphology {
  const rng = createRng((seed ^ 0x9e3779b9) >>> 0);
  const tailStyle = FUTURE_TAIL_STYLES[Math.floor(rng() * FUTURE_TAIL_STYLES.length)];

  return {
    // Distinct stylized expressive eye geometry (never tiny or awkward)
    eyeSize: Number(lerp(0.95, 1.13, rng()).toFixed(3)),
    eyeSlant: Number(lerp(0.16, 0.34, rng()).toFixed(3)),
    eyeRoundness: Number(lerp(0.72, 0.90, rng()).toFixed(3)),
    eyeSpacing: Number(lerp(0.42, 0.48, rng()).toFixed(3)),
    pupilWidth: Number(lerp(0.28, 0.40, rng()).toFixed(3)),

    // Distinct sleek body contour (ALWAYS slender waist, agile torso, never chunky or thick)
    waistTuck: Number(lerp(0.30, 0.42, rng()).toFixed(3)),
    chestDepth: Number(lerp(0.28, 0.38, rng()).toFixed(3)),
    hipWidth: Number(lerp(0.15, 0.23, rng()).toFixed(3)),
    shoulderWidth: Number(lerp(0.13, 0.20, rng()).toFixed(3)),
    torsoArch: Number(lerp(-0.015, 0.055, rng()).toFixed(3)),

    // Distinct sculpted feline face & ears (always elegant and harmonious)
    craniumWidth: Number(lerp(0.93, 1.04, rng()).toFixed(3)),
    cheekFullness: Number(lerp(0.07, 0.14, rng()).toFixed(3)),
    snoutLength: Number(lerp(0.94, 1.08, rng()).toFixed(3)),
    earTipRoundness: Number(lerp(0.36, 0.80, rng()).toFixed(3)),
    earWidthScale: Number(lerp(0.88, 1.12, rng()).toFixed(3)),
    earTuftLength: Number(lerp(0.78, 1.32, rng()).toFixed(3)),

    // Distinct full tail silhouette & carriage
    tailStyle,
    tailRestLift: Number(lerp(-1.04, -0.58, rng()).toFixed(3)),
    tailRingCount: 4 + Math.floor(rng() * 5), // 4..8 crisp rings
  };
}

/**
 * Returns the cat's own morphology ONLY for future cats that have one stored.
 * Existing cats keep `null` so their exact original appearance is untouched.
 */
export function getOptionalCatMorphology(dna: CatDNA): CatMorphology | null {
  return dna.morphology ?? null;
}

/**
 * Convenience helper for UI display labels.
 */
export function resolveCatMorphology(dna: CatDNA): CatMorphology {
  if (dna.morphology) return dna.morphology;
  return generateCatMorphology(dna.patternSeed + dna.seed);
}
