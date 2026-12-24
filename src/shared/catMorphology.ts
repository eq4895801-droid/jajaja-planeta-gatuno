import type { CatDNA, CatMorphology, CatTailStyle } from './types.ts';
import { createRng } from './planetMath.ts';

// 4 graceful, balanced full-tail silhouettes for FUTURE cats (never stubby or imperfect)
const FUTURE_TAIL_STYLES: CatTailStyle[] = [
  'long_whip',
  'plume',
  'curled_sabre',
  'slender_tuft',
];

function lerp(min: number, max: number, t: number): number {
  return min + (max - min) * t;
}

/**
 * Generates a harmonious, stylized, balanced CatMorphology for FUTURE cats only.
 * Guarantees every future cat has a graceful visible neck, slender waist tuck,
 * expressive eyes, smooth features, and a distinct full tail silhouette — never imperfect.
 */
export function generateCatMorphology(seed: number): CatMorphology {
  const rng = createRng((seed ^ 0x9e3779b9) >>> 0);
  const tailStyle = FUTURE_TAIL_STYLES[Math.floor(rng() * FUTURE_TAIL_STYLES.length)];

  return {
    // Distinct stylized expressive eye geometry (never tiny or awkward)
    eyeSize: Number(lerp(0.94, 1.14, rng()).toFixed(3)),
    eyeSlant: Number(lerp(0.16, 0.33, rng()).toFixed(3)),
    eyeRoundness: Number(lerp(0.72, 0.90, rng()).toFixed(3)),
    eyeSpacing: Number(lerp(0.42, 0.48, rng()).toFixed(3)),
    pupilWidth: Number(lerp(0.28, 0.42, rng()).toFixed(3)),

    // Distinct graceful body contour (always slender waist & balanced athletic proportions)
    waistTuck: Number(lerp(0.28, 0.40, rng()).toFixed(3)),
    chestDepth: Number(lerp(0.30, 0.42, rng()).toFixed(3)),
    hipWidth: Number(lerp(0.16, 0.26, rng()).toFixed(3)),
    shoulderWidth: Number(lerp(0.13, 0.22, rng()).toFixed(3)),
    torsoArch: Number(lerp(-0.02, 0.06, rng()).toFixed(3)),

    // Distinct sculpted feline face & ears (always harmonious)
    craniumWidth: Number(lerp(0.94, 1.06, rng()).toFixed(3)),
    cheekFullness: Number(lerp(0.08, 0.16, rng()).toFixed(3)),
    snoutLength: Number(lerp(0.92, 1.08, rng()).toFixed(3)),
    earTipRoundness: Number(lerp(0.38, 0.82, rng()).toFixed(3)),
    earWidthScale: Number(lerp(0.90, 1.14, rng()).toFixed(3)),
    earTuftLength: Number(lerp(0.75, 1.35, rng()).toFixed(3)),

    // Distinct full tail silhouette & carriage
    tailStyle,
    tailRestLift: Number(lerp(-1.02, -0.58, rng()).toFixed(3)),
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
