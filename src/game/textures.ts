import * as THREE from 'three';
import type { CatDNA } from '../shared/types';
import { createRng } from '../shared/planetMath';
import { getOptionalCatMorphology } from '../shared/catMorphology';

export interface TerrainTextureSet {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

function configureRepeat(
  tex: THREE.Texture,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor: boolean,
): void {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
}

// Tileable 2D value noise helper
function tileHash(x: number, y: number, period: number): number {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  const s = Math.sin(px * 127.1 + py * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function tileNoise(u: number, v: number, freq: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = tileHash(ix, iy, freq);
  const b = tileHash(ix + 1, iy, freq);
  const c = tileHash(ix, iy + 1, freq);
  const d = tileHash(ix + 1, iy + 1, freq);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * Generates a realistic, tileable PBR Earth / Soil / Loam / Pebble texture set.
 * Designed to blend cleanly with vertex colors (mossy valleys, rich dirt hills, rocky ridges).
 */
export function createRealisticTerrainTextures(maxAnisotropy: number): TerrainTextureSet {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Multi-octave tileable soil noise
      const nMacro = tileNoise(u, v, 8);
      const nMed = tileNoise(u, v, 24);
      const nFine = tileNoise(u, v, 64);
      const nMicro = tileNoise(u, v, 128);
      const h = nMacro * 0.42 + nMed * 0.28 + nFine * 0.19 + nMicro * 0.11;
      heightField[y * size + x] = h;

      // Subtle neutral-warm earth base (modulated by planet vertex colors for grass/dirt/rock zones!)
      // Keeping luminance well balanced so vertex colors read realistically
      const shade = 0.70 + (h - 0.5) * 0.52;
      let r = 188 * shade;
      let g = 172 * shade;
      let b = 152 * shade;

      // Soil clods and faint humus crevices
      if (nFine < 0.26 && nMed < 0.45) {
        r *= 0.80;
        g *= 0.76;
        b *= 0.72;
      }
      // Subtle mineral flecks & tiny pale grit
      if (nMicro > 0.88 && nFine > 0.56) {
        r = Math.min(240, r + 32);
        g = Math.min(234, g + 28);
        b = Math.min(224, b + 24);
      }

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, r));
      img.data[idx + 1] = Math.max(0, Math.min(255, g));
      img.data[idx + 2] = Math.max(0, Math.min(255, b));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Scatter subtle realistic pebbles, dry soil crumbs, and tiny organic twigs on top
  const rng = createRng(99412);
  for (let i = 0; i < 650; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const pr = 1.0 + rng() * 3.1;
    const tone = rng();
    if (tone < 0.45) {
      ctx.fillStyle = `rgba(98, 79, 64, ${0.22 + rng() * 0.28})`;
    } else if (tone < 0.78) {
      ctx.fillStyle = `rgba(148, 134, 118, ${0.25 + rng() * 0.25})`;
    } else {
      ctx.fillStyle = `rgba(198, 188, 174, ${0.20 + rng() * 0.25})`;
    }
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * (0.65 + rng() * 0.4), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    // Wrap around tile edges so seams stay invisible
    const hx = Math.floor(px) % size;
    const hy = Math.floor(py) % size;
    heightField[hy * size + hx] += 0.18;
  }

  // Subtle fine organic blades / root fibers
  ctx.lineWidth = 0.85;
  for (let i = 0; i < 240; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const ang = rng() * Math.PI * 2;
    const len = 3 + rng() * 6;
    ctx.strokeStyle =
      rng() > 0.5 ? 'rgba(110, 94, 68, 0.28)' : 'rgba(130, 146, 98, 0.24)';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Derive tangent-space normal map + roughness map from heightfield
  const normData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const strength = 2.8;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dX = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dY = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const nx = -dX * invLen;
      const ny = -dY * invLen;
      const nz = invLen;

      const idx = (y * size + x) * 4;
      normData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      normData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normData[idx + 3] = 255;

      // Rougher in crevices/soil, slightly less rough on pebble tops
      const h = heightField[y * size + x];
      const roughVal = Math.round(Math.max(175, Math.min(248, 238 - (h - 0.5) * 78)));
      roughData[idx] = roughVal;
      roughData[idx + 1] = roughVal;
      roughData[idx + 2] = roughVal;
      roughData[idx + 3] = 255;
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  const normalMap = new THREE.DataTexture(normData, size, size);
  const roughnessMap = new THREE.DataTexture(roughData, size, size);

  configureRepeat(albedoMap, 28, 28, maxAnisotropy, true);
  configureRepeat(normalMap, 28, 28, maxAnisotropy, false);
  configureRepeat(roughnessMap, 28, 28, maxAnisotropy, false);

  return { albedoMap, normalMap, roughnessMap };
}

export function createBarkTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;

  ctx.fillStyle = '#5c3c36';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rng = createRng(77123);
  for (let i = 0; i < 240; i++) {
    const x = rng() * size;
    const w = 1.5 + rng() * 5;
    const dark = rng() > 0.45;
    ctx.fillStyle = dark ? 'rgba(54, 32, 28, 0.5)' : 'rgba(116, 82, 72, 0.35)';
    ctx.fillRect(x, 0, w, size);
    bctx.fillStyle = dark ? 'rgba(40,40,40,0.4)' : 'rgba(210,210,210,0.35)';
    bctx.fillRect(x, 0, w, size);
  }
  // Cherry bark horizontal lenticels
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 8 + rng() * 20;
    ctx.fillStyle = 'rgba(155, 110, 98, 0.38)';
    ctx.fillRect(x, y, len, 1.8);
    bctx.fillStyle = 'rgba(235,235,235,0.4)';
    bctx.fillRect(x, y, len, 2);
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(bc);
  configureRepeat(map, 2, 3, maxAnisotropy, true);
  configureRepeat(bumpMap, 2, 3, maxAnisotropy, false);
  return { map, bumpMap };
}

export function createBlossomTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2c8d6';
  ctx.fillRect(0, 0, size, size);

  const rng = createRng(4411);
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 4 + rng() * 9;
    const pick = rng();
    ctx.fillStyle =
      pick < 0.35
        ? 'rgba(253, 232, 239, 0.65)'
        : pick < 0.72
          ? 'rgba(235, 168, 192, 0.55)'
          : 'rgba(212, 132, 162, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  configureRepeat(tex, 1, 1, maxAnisotropy, true);
  return tex;
}

export function createWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a37b56';
  ctx.fillRect(0, 0, size, size);

  const rng = createRng(5192);
  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(110, 78, 50, 0.22)' : 'rgba(205, 170, 132, 0.16)';
    ctx.fillRect(0, y, size, 2);
  }
  for (let p = 0; p < 4; p++) {
    const py = p * 64;
    ctx.fillStyle = 'rgba(65, 44, 28, 0.55)';
    ctx.fillRect(0, py, size, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  configureRepeat(tex, 2, 2, maxAnisotropy, true);
  return tex;
}

export function createYarnTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#dedede';
  ctx.fillRect(0, 0, size, size);

  const rng = createRng(8821);
  for (let i = 0; i < 140; i++) {
    ctx.strokeStyle = rng() > 0.4 ? 'rgba(255,255,255,0.45)' : 'rgba(110,110,110,0.4)';
    ctx.lineWidth = 2 + rng() * 3;
    ctx.beginPath();
    const y0 = rng() * size;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(
      size * 0.33,
      y0 + (rng() - 0.5) * 80,
      size * 0.66,
      y0 + (rng() - 0.5) * 80,
      size,
      y0 + (rng() - 0.5) * 40,
    );
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  configureRepeat(tex, 2, 2, maxAnisotropy, true);
  return tex;
}

export function createMoonTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(size * 0.42, size * 0.38, 12, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, '#f4f8ff');
  grad.addColorStop(0.65, '#d6e3f7');
  grad.addColorStop(1, '#b5c8e6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const rng = createRng(30303);
  // Subtle lunar maria
  for (let i = 0; i < 18; i++) {
    const x = 40 + rng() * (size - 80);
    const y = 40 + rng() * (size - 80);
    const r = 14 + rng() * 32;
    ctx.fillStyle = `rgba(130, 148, 178, ${0.14 + rng() * 0.14})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Craters
  for (let i = 0; i < 42; i++) {
    const x = 24 + rng() * (size - 48);
    const y = 24 + rng() * (size - 48);
    const r = 2 + rng() * 9;
    ctx.fillStyle = 'rgba(110, 128, 158, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x - r * 0.15, y - r * 0.15, r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10, 14, 24, 0.68)');
  grad.addColorStop(0.55, 'rgba(10, 14, 24, 0.34)');
  grad.addColorStop(1, 'rgba(10, 14, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export interface CatFurTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface CatSimpleTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function drawFurFlowVector(
  x: number,
  y: number,
  size: number,
  whorlX: number,
  whorlY: number,
  waveFreq: number,
  waveAmp: number,
): { dx: number; dy: number } {
  // Natural feline coat sweeps rearward (+y in UV) and gently fans from spine (u=0.5) toward flanks
  const u = x / size;
  const distFromSpine = u - 0.5;
  const spineFan = Math.sin(distFromSpine * Math.PI * 2) * 0.28;
  const wave = Math.sin(y * waveFreq + x * 0.014) * waveAmp;
  // Subtle unique cowlick/whorl perturbation per cat
  const wx = x - whorlX;
  const wy = y - whorlY;
  const wDist = Math.sqrt(wx * wx + wy * wy) + 18;
  const whorlInfl = Math.exp(-wDist / 90) * 0.45;
  const dx = spineFan + wave + (-wy / wDist) * whorlInfl;
  const dy = 1.0 + (wx / wDist) * whorlInfl * 0.4;
  const mag = Math.hypot(dx, dy) || 1;
  return { dx: dx / mag, dy: dy / mag };
}

/**
 * Generates a truly unique, photographic-grade procedural PBR fur texture set
 * (albedo map + hair-strand bumpMap + silky roughnessMap) keyed strictly to dna.patternSeed.
 */
export function createCatFurTextureSet(dna: CatDNA, maxAnisotropy: number): CatFurTextureSet {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  const rng = createRng(dna.patternSeed);

  // Per-cat unique micro-coat parameters (never identical across two cats)
  const hairLenMin = 6 + rng() * 3.5;
  const hairLenMax = hairLenMin + 8 + rng() * 7;
  const hairThickness = 0.8 + rng() * 0.65;
  const waveFreq = 0.015 + rng() * 0.025;
  const waveAmp = 0.14 + rng() * 0.24;
  const whorlX = (0.18 + rng() * 0.64) * size;
  const whorlY = (0.18 + rng() * 0.64) * size;
  const dorsalWidth = 0.08 + rng() * 0.07;
  const stripeTilt = (rng() - 0.5) * 0.36;
  const tickingContrast = 0.18 + rng() * 0.16;

  // Derived fur tonal palette (deep roots, warm mid, silky highlight tips)
  const primaryCol = new THREE.Color(dna.colors.primary);
  const secondaryCol = new THREE.Color(dna.colors.secondary);
  const markingCol = new THREE.Color(dna.colors.marking);
  const rootDark = primaryCol.clone().multiplyScalar(0.56);
  const tipLight = secondaryCol.clone().lerp(new THREE.Color('#fff4df'), 0.28);
  const warmMid = primaryCol.clone().offsetHSL((rng() - 0.5) * 0.04, 0.06, 0.08);
  const coolShade = primaryCol.clone().lerp(markingCol, 0.52);

  // Initialize bump & roughness undercoat
  bCtx.fillStyle = '#5a5a5a';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc'; // ~0.86 matte undercoat
  rCtx.fillRect(0, 0, size, size);

  // Base dorsal-to-ventral agouti gradient
  const baseGrad = ctx.createLinearGradient(0, 0, size, 0);
  baseGrad.addColorStop(0.0, '#' + secondaryCol.getHexString());
  baseGrad.addColorStop(0.20, '#' + primaryCol.getHexString());
  baseGrad.addColorStop(0.50, '#' + coolShade.getHexString());
  baseGrad.addColorStop(0.80, '#' + primaryCol.getHexString());
  baseGrad.addColorStop(1.0, '#' + secondaryCol.getHexString());
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic coat mottling for natural depth beneath fur hairs
  for (let i = 0; i < 110; i++) {
    ctx.globalAlpha = 0.12 + rng() * 0.14;
    ctx.fillStyle = rng() > 0.5 ? '#' + warmMid.getHexString() : '#' + rootDark.getHexString();
    ctx.beginPath();
    ctx.ellipse(
      rng() * size,
      rng() * size,
      18 + rng() * 44,
      10 + rng() * 28,
      (rng() - 0.5) * 1.1,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Pattern markings (unique seed per cat!)
  if (dna.pattern === 'tabby' || dna.pattern === 'dappled') {
    // Organic irregular dorsal spine stripe
    ctx.fillStyle = dna.colors.marking;
    ctx.globalAlpha = 0.68;
    ctx.beginPath();
    ctx.moveTo(size * (0.5 - dorsalWidth * 0.5), 0);
    for (let y = 0; y <= size; y += 32) {
      const wob = Math.sin(y * 0.03 + dna.patternSeed) * 6;
      ctx.lineTo(size * (0.5 - dorsalWidth * 0.5) + wob, y);
    }
    for (let y = size; y >= 0; y -= 32) {
      const wob = Math.sin(y * 0.03 + dna.patternSeed) * 6;
      ctx.lineTo(size * (0.5 + dorsalWidth * 0.5) + wob, y);
    }
    ctx.closePath();
    ctx.fill();

    // Unique broken mackerel stripes & wildcat rosettes
    const rows = dna.pattern === 'tabby' ? 12 + Math.floor(rng() * 6) : 16 + Math.floor(rng() * 7);
    for (let i = 0; i < rows; i++) {
      const y = ((i + 0.5) / rows) * size + (rng() - 0.5) * 16;
      const thick = (dna.pattern === 'tabby' ? 8 : 10) + rng() * 11;
      const segments = dna.pattern === 'tabby' ? 2 + Math.floor(rng() * 4) : 4 + Math.floor(rng() * 4);
      for (let s = 0; s < segments; s++) {
        const x0 = (s / segments) * size + (rng() - 0.5) * 30;
        const w = (size / segments) * (0.48 + rng() * 0.40);
        const cx = x0 + w * 0.5;
        const cy = y + Math.sin(cx * 0.02 + dna.patternSeed * 0.1) * 12;
        ctx.globalAlpha = 0.36 + rng() * 0.44;
        ctx.fillStyle = dna.colors.marking;
        ctx.beginPath();
        ctx.ellipse(cx, cy, w * 0.46, thick * (0.42 + rng() * 0.36), stripeTilt + (rng() - 0.5) * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  } else if (dna.pattern === 'calico') {
    const patches = 14 + Math.floor(rng() * 8);
    for (let i = 0; i < patches; i++) {
      ctx.fillStyle = i % 2 === 0 ? dna.colors.secondary : dna.colors.marking;
      ctx.globalAlpha = 0.80;
      ctx.beginPath();
      ctx.ellipse(
        rng() * size,
        rng() * size,
        36 + rng() * 76,
        28 + rng() * 58,
        rng() * Math.PI,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (dna.pattern === 'bicolor' || dna.pattern === 'tuxedo') {
    ctx.fillStyle = dna.colors.secondary;
    const band = (dna.pattern === 'tuxedo' ? 0.34 : 0.42) + (rng() - 0.5) * 0.08;
    ctx.beginPath();
    ctx.moveTo(0, size * band);
    ctx.bezierCurveTo(size * 0.3, size * (band - 0.11), size * 0.7, size * (band + 0.11), size, size * band);
    ctx.lineTo(size, size);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();
  } else if (dna.pattern === 'siamese') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, dna.colors.marking);
    grad.addColorStop(0.28, dna.colors.primary);
    grad.addColorStop(0.72, dna.colors.primary);
    grad.addColorStop(1, dna.colors.marking);
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.globalAlpha = 1;
  }

  // Unique small black wildcat spots & freckles across flanks, torso, and legs
  // (drawn before fur strands so hairs naturally layer over the spots!)
  const spotRng = createRng(dna.patternSeed + 523);
  const spotCount = 34 + Math.floor(spotRng() * 26);
  for (let i = 0; i < spotCount; i++) {
    const uPos = 0.14 + spotRng() * 0.72; // avoid center belly seam slightly so sides/legs/back stay crisp
    const x = uPos * size;
    const y = spotRng() * size;
    const rx = 3.2 + spotRng() * 5.8;
    const ry = 2.6 + spotRng() * 4.8;
    ctx.fillStyle = spotRng() > 0.35 ? '#0e0b0a' : '#1b1512';
    ctx.globalAlpha = 0.72 + spotRng() * 0.24;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, spotRng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Dense multi-layered individual directional fur strands (albedo + bump + roughness synced!)
  const strandCount = 15500;
  const paletteHex = [
    '#' + rootDark.getHexString(),
    '#' + coolShade.getHexString(),
    '#' + primaryCol.getHexString(),
    '#' + warmMid.getHexString(),
    '#' + tipLight.getHexString(),
  ];

  ctx.lineCap = 'round';
  bCtx.lineCap = 'round';
  rCtx.lineCap = 'round';

  for (let i = 0; i < strandCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const flow = drawFurFlowVector(x, y, size, whorlX, whorlY, waveFreq, waveAmp);
    const len = hairLenMin + rng() * (hairLenMax - hairLenMin);
    const jx = (rng() - 0.5) * 1.4;
    const x2 = x + flow.dx * len + jx;
    const y2 = y + flow.dy * len;
    const layerPick = rng();
    const lw = hairThickness * (0.65 + rng() * 0.75);

    // Paint subtle shadow hair root, mid body, or bright agouti tip
    if (layerPick < 0.24) {
      ctx.strokeStyle = paletteHex[0];
      ctx.globalAlpha = tickingContrast * 1.15;
      bCtx.strokeStyle = 'rgba(28, 28, 28, 0.42)';
      rCtx.strokeStyle = 'rgba(238, 238, 238, 0.35)';
    } else if (layerPick < 0.48) {
      ctx.strokeStyle = paletteHex[1];
      ctx.globalAlpha = tickingContrast * 1.10;
      bCtx.strokeStyle = 'rgba(85, 85, 85, 0.38)';
      rCtx.strokeStyle = 'rgba(210, 210, 210, 0.30)';
    } else if (layerPick < 0.72) {
      ctx.strokeStyle = paletteHex[2];
      ctx.globalAlpha = 0.24;
      bCtx.strokeStyle = 'rgba(138, 138, 138, 0.38)';
      rCtx.strokeStyle = 'rgba(186, 186, 186, 0.30)';
    } else if (layerPick < 0.89) {
      ctx.strokeStyle = paletteHex[3];
      ctx.globalAlpha = 0.22;
      bCtx.strokeStyle = 'rgba(188, 188, 188, 0.42)';
      rCtx.strokeStyle = 'rgba(164, 164, 164, 0.32)';
    } else {
      // Silky bright guard-hair tips catching sunlight & moonlight
      ctx.strokeStyle = paletteHex[4];
      ctx.globalAlpha = 0.16 + rng() * 0.14;
      bCtx.strokeStyle = 'rgba(236, 236, 236, 0.46)';
      rCtx.strokeStyle = 'rgba(138, 138, 138, 0.36)';
    }

    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    bCtx.lineWidth = lw * 1.05;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();

    rCtx.lineWidth = lw;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x2, y2);
    rCtx.stroke();
  }
  ctx.globalAlpha = 1;

  // Fine crisp tuft highlights for macro tactile realism
  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const flow = drawFurFlowVector(x, y, size, whorlX, whorlY, waveFreq, waveAmp);
    const len = 8 + rng() * 11;
    ctx.strokeStyle = rng() > 0.45 ? 'rgba(255, 245, 224, 0.18)' : 'rgba(20, 15, 11, 0.22)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + flow.dx * len, y + flow.dy * len);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates a realistic feline head/face texture + matching hair-flow bumpMap
 * with unique tabby "M" forehead, eyeliner smudges, cheek stripes, and dense facial fur.
 */
export function createCatFaceTextureSet(dna: CatDNA, maxAnisotropy: number): CatSimpleTextureSet {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const rng = createRng(dna.patternSeed + 101);
  const cx = size * 0.5;
  const cy = size * 0.52;

  const primaryCol = new THREE.Color(dna.colors.primary);
  const secondaryCol = new THREE.Color(dna.colors.secondary);
  const markingCol = new THREE.Color(dna.colors.marking);
  const rootDark = primaryCol.clone().multiplyScalar(0.54);
  const tipLight = secondaryCol.clone().lerp(new THREE.Color('#fff5e4'), 0.30);

  ctx.fillStyle = '#' + primaryCol.getHexString();
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#686868';
  bCtx.fillRect(0, 0, size, size);

  // Subtle forehead & crown shading
  const crownGrad = ctx.createRadialGradient(cx, size * 0.24, 24, cx, size * 0.38, size * 0.48);
  crownGrad.addColorStop(0, '#' + markingCol.getHexString());
  crownGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = dna.pattern === 'solid' ? 0.20 : 0.40;
  ctx.fillStyle = crownGrad;
  ctx.fillRect(0, 0, size, size);
  ctx.globalAlpha = 1;

  // Soft pale eye rings & nose bridge highlight (unique width per cat)
  const bridgeSpread = 42 + rng() * 16;
  ctx.fillStyle = '#' + secondaryCol.getHexString();
  ctx.globalAlpha = 0.36;
  ctx.beginPath();
  ctx.ellipse(cx, size * 0.58, bridgeSpread, 72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Unique darker charcoal-black forehead "M" & wildcat cheek stripes
  const darkStripeCol = markingCol.clone().lerp(new THREE.Color('#0a0807'), 0.74);
  if (dna.pattern !== 'solid') {
    const mJitter = (rng() - 0.5) * 10;
    const mThick = 10 + rng() * 5;
    ctx.strokeStyle = '#' + darkStripeCol.getHexString();
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.86 + rng() * 0.10;
    const streaks = [
      { x0: cx - 36 - mJitter * 0.3, x1: cx - 54 - mJitter, y0: 196, y1: 62, w: mThick + 2.5 },
      { x0: cx - 14, x1: cx - 22 - mJitter * 0.4, y0: 198, y1: 54, w: mThick + 0.5 },
      { x0: cx + 14, x1: cx + 22 + mJitter * 0.4, y0: 198, y1: 54, w: mThick + 0.5 },
      { x0: cx + 36 + mJitter * 0.3, x1: cx + 54 + mJitter, y0: 196, y1: 62, w: mThick + 2.5 },
    ];
    for (const st of streaks) {
      ctx.lineWidth = st.w;
      ctx.beginPath();
      ctx.moveTo(st.x0, st.y0);
      ctx.quadraticCurveTo((st.x0 + st.x1) * 0.5 + (rng() - 0.5) * 8, (st.y0 + st.y1) * 0.5, st.x1, st.y1);
      ctx.stroke();
    }

    // Sweeping cheek stripes radiating gracefully back from outer eye corners
    const cheekCurve = (rng() - 0.5) * 18;
    for (const side of [-1, 1]) {
      ctx.lineWidth = 8 + rng() * 3;
      ctx.beginPath();
      ctx.moveTo(cx + side * 66, 250);
      ctx.quadraticCurveTo(cx + side * 130, 232 + cheekCurve, cx + side * 204, 258 + cheekCurve);
      ctx.stroke();

      ctx.lineWidth = 7 + rng() * 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + side * 58, 286);
      ctx.quadraticCurveTo(cx + side * 124, 294 + cheekCurve * 0.7, cx + side * 194, 326 + cheekCurve);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Dense directional facial fur radiating naturally away from the nose bridge
  ctx.lineCap = 'round';
  bCtx.lineCap = 'round';
  const faceStrands = 9200;
  for (let i = 0; i < faceStrands; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = x - cx;
    const ry = y - (cy + 30);
    const dist = Math.hypot(rx, ry) + 16;
    const dirX = rx / dist;
    const dirY = ry / dist - (y < cy ? 0.35 : -0.15);
    const mag = Math.hypot(dirX, dirY) || 1;
    const len = 4 + rng() * 8.5;
    const x2 = x + (dirX / mag) * len;
    const y2 = y + (dirY / mag) * len;

    const p = rng();
    if (p < 0.25) {
      ctx.strokeStyle = '#' + rootDark.getHexString();
      ctx.globalAlpha = 0.20;
      bCtx.strokeStyle = 'rgba(34,34,34,0.38)';
    } else if (p < 0.55) {
      ctx.strokeStyle = '#' + primaryCol.getHexString();
      ctx.globalAlpha = 0.26;
      bCtx.strokeStyle = 'rgba(130,130,130,0.38)';
    } else if (p < 0.82) {
      ctx.strokeStyle = '#' + secondaryCol.getHexString();
      ctx.globalAlpha = 0.19;
      bCtx.strokeStyle = 'rgba(186,186,186,0.40)';
    } else {
      ctx.strokeStyle = '#' + tipLight.getHexString();
      ctx.globalAlpha = 0.18;
      bCtx.strokeStyle = 'rgba(235,235,235,0.45)';
    }
    ctx.lineWidth = 0.7 + rng() * 0.65;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    bCtx.lineWidth = 0.85;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();
  }
  ctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Generates a luminous, jeweled 256px feline iris texture.
 * Existing cats (`useUniqueColor = false`) keep their exact original warm golden iris;
 * future cats (`useUniqueColor = true`) honor their own unique irisHex jewel color.
 */
export function createCatIrisTexture(
  irisHex: string,
  patternSeed = 7711,
  useUniqueColor = false,
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  if (!useUniqueColor) {
    // Exact original warm golden feline iris for all previously existing cats
    const raw = new THREE.Color(irisHex);
    const goldBase = new THREE.Color('#e3a724').lerp(raw, 0.14);
    const innerRing = new THREE.Color('#ffe072');
    const outerShade = new THREE.Color('#9c630c');
    const darkEdge = new THREE.Color('#3b2205');

    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.5);
    grad.addColorStop(0.0, '#fff2ad');
    grad.addColorStop(0.32, '#' + innerRing.getHexString());
    grad.addColorStop(0.58, '#' + goldBase.getHexString());
    grad.addColorStop(0.84, '#' + outerShade.getHexString());
    grad.addColorStop(0.95, '#' + darkEdge.getHexString());
    grad.addColorStop(1.0, '#140b03');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const rng = createRng(7711);
    const fiberCount = 180;
    for (let i = 0; i < fiberCount; i++) {
      const ang = (i / fiberCount) * Math.PI * 2 + (rng() - 0.5) * 0.04;
      const r0 = 26 + rng() * 18;
      const r1 = 98 + rng() * 24;
      const bright = rng();
      if (bright < 0.48) ctx.strokeStyle = 'rgba(255, 232, 132, 0.30)';
      else if (bright < 0.78) ctx.strokeStyle = 'rgba(196, 128, 18, 0.28)';
      else ctx.strokeStyle = 'rgba(112, 62, 8, 0.32)';
      ctx.lineWidth = 0.9 + rng() * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }

    for (let i = 0; i < 42; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 48 + rng() * 60;
      ctx.fillStyle = 'rgba(255, 240, 170, 0.26)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 1.5 + rng() * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(22, 14, 6, 0.78)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.47, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const rng = createRng(patternSeed + 7711);
  const raw = new THREE.Color(irisHex);
  const hsl = { h: 0, s: 0, l: 0 };
  raw.getHSL(hsl);
  const base = raw.clone().setHSL(hsl.h, Math.min(0.88, Math.max(0.42, hsl.s)), Math.min(0.62, Math.max(0.40, hsl.l)));
  const innerBright = base.clone().offsetHSL((rng() - 0.5) * 0.04, 0.12, 0.24);
  const innerRing = base.clone().offsetHSL((rng() - 0.5) * 0.05, 0.16, 0.14);
  const outerShade = base.clone().offsetHSL((rng() - 0.5) * 0.04, 0.05, -0.22);
  const darkEdge = base.clone().multiplyScalar(0.24);

  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.5);
  grad.addColorStop(0.0, '#' + innerBright.getHexString());
  grad.addColorStop(0.28 + rng() * 0.12, '#' + innerRing.getHexString());
  grad.addColorStop(0.58, '#' + base.getHexString());
  grad.addColorStop(0.84, '#' + outerShade.getHexString());
  grad.addColorStop(0.95, '#' + darkEdge.getHexString());
  grad.addColorStop(1.0, '#0f0d0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const fiberCount = 140 + Math.floor(rng() * 90);
  const brightFiber = innerBright.clone().lerp(new THREE.Color('#ffffff'), 0.35);
  const darkFiber = outerShade.clone().multiplyScalar(0.55);
  for (let i = 0; i < fiberCount; i++) {
    const ang = (i / fiberCount) * Math.PI * 2 + (rng() - 0.5) * 0.045;
    const r0 = 24 + rng() * 18;
    const r1 = 98 + rng() * 24;
    const pick = rng();
    if (pick < 0.46) ctx.strokeStyle = `rgba(${Math.round(brightFiber.r * 255)}, ${Math.round(brightFiber.g * 255)}, ${Math.round(brightFiber.b * 255)}, 0.30)`;
    else if (pick < 0.78) ctx.strokeStyle = `rgba(${Math.round(base.r * 255)}, ${Math.round(base.g * 255)}, ${Math.round(base.b * 255)}, 0.28)`;
    else ctx.strokeStyle = `rgba(${Math.round(darkFiber.r * 255)}, ${Math.round(darkFiber.g * 255)}, ${Math.round(darkFiber.b * 255)}, 0.32)`;
    ctx.lineWidth = 0.9 + rng() * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.stroke();
  }

  const flecks = 24 + Math.floor(rng() * 34);
  for (let i = 0; i < flecks; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 44 + rng() * 62;
    ctx.fillStyle = `rgba(${Math.round(brightFiber.r * 255)}, ${Math.round(brightFiber.g * 255)}, ${Math.round(brightFiber.b * 255)}, 0.25)`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 1.4 + rng() * 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(18, 16, 15, 0.74)';
  ctx.lineWidth = 7 + rng() * 5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.47, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a unique banded wildcat tail texture + matching directional fur bumpMap.
 */
export function createCatTailTextureSet(dna: CatDNA, maxAnisotropy: number): CatSimpleTextureSet {
  const size = 256;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const rng = createRng(dna.patternSeed + 307);
  ctx.fillStyle = dna.colors.primary;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#686868';
  bCtx.fillRect(0, 0, size, size);

  // Preserve exact original tail banding for existing cats; use morphology for future cats
  const morph = getOptionalCatMorphology(dna);
  const deepRingCol = new THREE.Color(dna.colors.marking).lerp(new THREE.Color('#0c0a09'), 0.62);
  if (!morph) {
    const bandCount = 5 + Math.floor(rng() * 3);
    for (let i = 0; i < bandCount; i++) {
      const y = ((i + 0.5) / bandCount) * size + (rng() - 0.5) * 14;
      const h = 14 + rng() * 14;
      const isJetBlack = i % 2 === 1 || rng() > 0.55;
      ctx.fillStyle = isJetBlack ? '#0b0908' : '#' + deepRingCol.getHexString();
      ctx.globalAlpha = isJetBlack ? 0.90 : 0.78 + rng() * 0.14;
      ctx.fillRect(0, y - h * 0.5, size, h);
    }
  } else {
    const bandCount = morph.tailRingCount;
    for (let i = 0; i < bandCount; i++) {
      const y = ((i + 0.5) / bandCount) * size + (rng() - 0.5) * 14;
      const h = (morph.tailStyle === 'plume' ? 18 : 11) + rng() * 14;
      const isJetBlack = i % 2 === 1 || rng() > 0.55;
      ctx.fillStyle = isJetBlack ? '#0b0908' : '#' + deepRingCol.getHexString();
      ctx.globalAlpha = morph.tailStyle === 'plume' ? 0.58 + rng() * 0.26 : isJetBlack ? 0.88 : 0.74 + rng() * 0.16;
      ctx.fillRect(0, y - h * 0.5, size, h);
    }
  }
  ctx.globalAlpha = 1;

  // Fine directional tail hairs sweeping toward tip
  for (let i = 0; i < 3600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 5 + rng() * 11;
    const dx = (rng() - 0.5) * 2.2;
    ctx.strokeStyle = rng() > 0.45 ? 'rgba(255,244,222,0.16)' : 'rgba(22,16,12,0.20)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + len);
    ctx.stroke();

    bCtx.strokeStyle = rng() > 0.5 ? 'rgba(210,210,210,0.42)' : 'rgba(42,42,42,0.42)';
    bCtx.lineWidth = 1.0;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + dx, y + len);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

export interface PlaygroundPBRSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Brushed luxury gold metal PBR texture set (seesaw hardware, frame, trim, handles).
 */
export function createBrushedGoldTextureSet(maxAnisotropy: number): PlaygroundPBRSet {
  const size = 256;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#d8af47');
  grad.addColorStop(0.5, '#f0cc66');
  grad.addColorStop(1, '#c39732');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848'; // sleek satin metal (~0.28)
  rCtx.fillRect(0, 0, size, size);

  const rng = createRng(62101);
  for (let i = 0; i < 650; i++) {
    const y = rng() * size;
    const x = rng() * size;
    const len = 30 + rng() * 140;
    const light = rng() > 0.45;
    ctx.strokeStyle = light ? 'rgba(255, 238, 178, 0.24)' : 'rgba(136, 98, 22, 0.22)';
    ctx.lineWidth = 0.7 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();

    bCtx.strokeStyle = light ? 'rgba(185,185,185,0.3)' : 'rgba(75,75,75,0.3)';
    bCtx.lineWidth = 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + len, y);
    bCtx.stroke();

    rCtx.strokeStyle = light ? 'rgba(54,54,54,0.32)' : 'rgba(105,105,105,0.28)';
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + len, y);
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  configureRepeat(map, 2, 2, maxAnisotropy, true);
  configureRepeat(bumpMap, 2, 2, maxAnisotropy, false);
  configureRepeat(roughnessMap, 2, 2, maxAnisotropy, false);
  return { map, bumpMap, roughnessMap };
}

/**
 * Rich deep burgundy lacquered wood/composite PBR texture set (seesaw beam & seats).
 */
export function createBurgundyLacquerTextureSet(maxAnisotropy: number): PlaygroundPBRSet {
  const size = 256;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#5e1428';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, size, size);

  const rng = createRng(62209);
  for (let i = 0; i < 480; i++) {
    const y = rng() * size;
    const w = 0.8 + rng() * 2.2;
    const dark = rng() > 0.45;
    ctx.strokeStyle = dark ? 'rgba(48, 6, 18, 0.36)' : 'rgba(132, 34, 62, 0.28)';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.33,
      y + (rng() - 0.5) * 14,
      size * 0.66,
      y + (rng() - 0.5) * 14,
      size,
      y,
    );
    ctx.stroke();

    bCtx.strokeStyle = dark ? 'rgba(62,62,62,0.34)' : 'rgba(175,175,175,0.28)';
    bCtx.lineWidth = w * 0.9;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();

    rCtx.strokeStyle = dark ? 'rgba(115,115,115,0.32)' : 'rgba(68,68,68,0.28)';
    rCtx.lineWidth = w;
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.lineTo(size, y);
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  configureRepeat(map, 3, 1, maxAnisotropy, true);
  configureRepeat(bumpMap, 3, 1, maxAnisotropy, false);
  configureRepeat(roughnessMap, 3, 1, maxAnisotropy, false);
  return { map, bumpMap, roughnessMap };
}

/**
 * Dark metallic rose-pink anodized steel tube PBR texture set (tall 3-tier swings).
 * Tuned to catch vivid Sun and Moon specular reflections along cylindrical poles!
 */
export function createDarkPinkMetalTextureSet(maxAnisotropy: number): PlaygroundPBRSet {
  const size = 256;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#8d2b57');
  grad.addColorStop(0.5, '#b63c72');
  grad.addColorStop(1, '#7c244b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#363636'; // crisp glossy anodized metal (~0.21)
  rCtx.fillRect(0, 0, size, size);

  const rng = createRng(62333);
  // Subtle lathe/brushed circumferential metal sheen streaks
  for (let i = 0; i < 420; i++) {
    const y = rng() * size;
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(244, 152, 194, 0.22)' : 'rgba(84, 18, 48, 0.26)';
    ctx.lineWidth = 0.6 + rng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    bCtx.strokeStyle = rng() > 0.5 ? 'rgba(170,170,170,0.22)' : 'rgba(80,80,80,0.24)';
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();

    rCtx.strokeStyle = rng() > 0.5 ? 'rgba(40,40,40,0.35)' : 'rgba(92,92,92,0.26)';
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.lineTo(size, y);
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  configureRepeat(map, 1, 5, maxAnisotropy, true);
  configureRepeat(bumpMap, 1, 5, maxAnisotropy, false);
  configureRepeat(roughnessMap, 1, 5, maxAnisotropy, false);
  return { map, bumpMap, roughnessMap };
}

/**
 * Twisted braided outdoor climbing/swing rope texture + bump map.
 */
export function createRopeTextureSet(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 128;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = '#c4a97d';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  for (let i = -size; i < size * 2; i += 16) {
    ctx.strokeStyle = '#8b6d46';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.strokeStyle = '#e0c9a2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(i + 4, 0);
    ctx.lineTo(i + size + 4, size);
    ctx.stroke();

    bCtx.strokeStyle = '#d8d8d8';
    bCtx.lineWidth = 6;
    bCtx.beginPath();
    bCtx.moveTo(i + 4, 0);
    bCtx.lineTo(i + size + 4, size);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  configureRepeat(map, 1, 14, maxAnisotropy, true);
  configureRepeat(bumpMap, 1, 14, maxAnisotropy, false);
  return { map, bumpMap };
}

/**
 * Glossy burgundy fiberglass slide texture with organic pink spots ("Burdeo con manchas rosa").
 */
export function createBurgundyPinkSpotSlideTextureSet(maxAnisotropy: number): PlaygroundPBRSet {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  // Rich glossy burgundy base
  ctx.fillStyle = '#5e162c';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#3c3c3c'; // smooth slick fiberglass (~0.23)
  rCtx.fillRect(0, 0, size, size);

  const rng = createRng(62488);
  // Subtle resin swirl sheen
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(116, 30, 58, 0.24)' : 'rgba(56, 10, 24, 0.26)';
    ctx.lineWidth = 4 + rng() * 10;
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (rng() - 0.5) * 32);
    ctx.stroke();
  }

  // Organic scattered pink spots (wrapped across tile borders so seams stay seamless!)
  const spotPalette = ['#e878a5', '#f39fc0', '#d8578c', '#f5b6cf'];
  for (let i = 0; i < 68; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = 12 + rng() * 26;
    const ry = rx * (0.68 + rng() * 0.45);
    const rot = rng() * Math.PI;
    const col = spotPalette[Math.floor(rng() * spotPalette.length)];
    const alpha = 0.78 + rng() * 0.20;

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (cx + ox + rx < 0 || cx + ox - rx > size || cy + oy + ry < 0 || cy + oy - ry > size) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(cx + ox, cy + oy, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        bCtx.save();
        bCtx.fillStyle = 'rgba(148,148,148,0.45)';
        bCtx.beginPath();
        bCtx.ellipse(cx + ox, cy + oy, rx, ry, rot, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.restore();

        rCtx.save();
        rCtx.fillStyle = 'rgba(44,44,44,0.45)';
        rCtx.beginPath();
        rCtx.ellipse(cx + ox, cy + oy, rx, ry, rot, 0, Math.PI * 2);
        rCtx.fill();
        rCtx.restore();
      }
    }
  }

  // Faint realistic longitudinal slide wear tracks
  for (let i = 0; i < 40; i++) {
    const x = rng() * size;
    rCtx.strokeStyle = 'rgba(92,92,92,0.22)';
    rCtx.lineWidth = 1.5 + rng() * 2.5;
    rCtx.beginPath();
    rCtx.moveTo(x, 0);
    rCtx.lineTo(x + (rng() - 0.5) * 6, size);
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  configureRepeat(map, 1, 6, maxAnisotropy, true);
  configureRepeat(bumpMap, 1, 6, maxAnisotropy, false);
  configureRepeat(roughnessMap, 1, 6, maxAnisotropy, false);
  return { map, bumpMap, roughnessMap };
}

/**
 * Outdoor composite plank decking texture set (slide stairs, landings & top platform).
 */
export function createDeckPlankTextureSet(maxAnisotropy: number): PlaygroundPBRSet {
  const size = 256;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#9c704c';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#b0b0b0';
  rCtx.fillRect(0, 0, size, size);

  const rng = createRng(62717);
  const plankCount = 4;
  const ph = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * ph;
    const tone = (rng() - 0.5) * 18;
    ctx.fillStyle = `rgb(${156 + tone}, ${112 + tone * 0.8}, ${76 + tone * 0.6})`;
    ctx.fillRect(0, y0 + 2, size, ph - 4);
    // Plank gap groove
    ctx.fillStyle = '#3b2616';
    ctx.fillRect(0, y0, size, 3);
    bCtx.fillStyle = '#1f1f1f';
    bCtx.fillRect(0, y0, size, 4);
    rCtx.fillStyle = '#ececec';
    rCtx.fillRect(0, y0, size, 4);

    // Fine wood grain streaks
    for (let g = 0; g < 60; g++) {
      const gy = y0 + 4 + rng() * (ph - 8);
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(92,58,34,0.28)' : 'rgba(202,162,120,0.22)';
      ctx.lineWidth = 1 + rng() * 1.4;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(size, gy + (rng() - 0.5) * 4);
      ctx.stroke();
    }
    // Subtle anti-slip deck fasteners
    for (const bx of [18, size - 18]) {
      ctx.fillStyle = '#5c4d3c';
      ctx.beginPath();
      ctx.arc(bx, y0 + ph * 0.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  configureRepeat(map, 2, 2, maxAnisotropy, true);
  configureRepeat(bumpMap, 2, 2, maxAnisotropy, false);
  configureRepeat(roughnessMap, 2, 2, maxAnisotropy, false);
  return { map, bumpMap, roughnessMap };
}

/**
 * Neutral pearlescent brushed automotive/aerospace metal texture set.
 * Tinted per-ship via material color so all 10 dark-pink ships share GPU textures with distinct hues!
 */
export function createShipMetalTextureSet(maxAnisotropy: number): PlaygroundPBRSet {
  const size = 256;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#3c3c3c'; // glossy clearcoat finish
  rCtx.fillRect(0, 0, size, size);

  const rng = createRng(90421);
  // Subtle directional brushed sheen + metallic pearl flake
  for (let i = 0; i < 420; i++) {
    const y = rng() * size;
    const x = rng() * size;
    const w = 18 + rng() * 54;
    const shade = 212 + Math.floor(rng() * 44);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.16)`;
    ctx.fillRect(x, y, w, 1.5);
    const rv = 48 + Math.floor(rng() * 40);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rCtx.fillRect(x, y, w, 1.5);
  }
  // Micro metallic shimmer flecks
  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const bright = rng() > 0.45 ? 255 : 185;
    ctx.fillStyle = `rgba(${bright},${bright},${bright},0.14)`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }
  // Fine aerodynamic panel seams
  ctx.strokeStyle = 'rgba(60, 60, 65, 0.34)';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = '#303030';
  bCtx.lineWidth = 2.5;
  rCtx.strokeStyle = '#b8b8b8';
  rCtx.lineWidth = 2.5;
  for (const pos of [size * 0.5, 4]) {
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, pos);
    bCtx.lineTo(size, pos);
    bCtx.stroke();
    rCtx.beginPath();
    rCtx.moveTo(0, pos);
    rCtx.lineTo(size, pos);
    rCtx.stroke();
  }
  // Tiny polished seam rivets
  for (let rx = 18; rx < size; rx += 36) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(rx, 10, 1.5, 0, Math.PI * 2);
    ctx.fill();
    bCtx.fillStyle = '#c8c8c8';
    bCtx.beginPath();
    bCtx.arc(rx, 10, 1.6, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  configureRepeat(map, 2, 2, maxAnisotropy, true);
  configureRepeat(bumpMap, 2, 2, maxAnisotropy, false);
  configureRepeat(roughnessMap, 2, 2, maxAnisotropy, false);
  return { map, bumpMap, roughnessMap };
}

/**
 * Detailed brushed metallic non-slip aerospace deck flooring texture (panels, raised ribs, diamond treads & rivets).
 */
export function createShipDeckTextureSet(maxAnisotropy: number): PlaygroundPBRSet {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  // Rich dark plum-slate metallic floor base
  ctx.fillStyle = '#331f2e';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#585858';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#b8b8b8';
  rCtx.fillRect(0, 0, size, size);

  // Subtle horizontal brushed metallic grain
  for (let i = 0; i < 650; i++) {
    const y = Math.random() * size;
    const x = Math.random() * size;
    const w = 24 + Math.random() * 90;
    const lum = Math.random() > 0.5 ? 'rgba(255, 215, 232, 0.05)' : 'rgba(10, 4, 9, 0.08)';
    ctx.fillStyle = lum;
    ctx.fillRect(x, y, w, 1.5);
    rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(210,210,210,0.08)' : 'rgba(130,130,130,0.08)';
    rCtx.fillRect(x, y, w, 2);
  }

  // Sculpted ribbed tread slats + alternating raised diamond grip bars
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = '#472d40';
    ctx.fillRect(4, y + 5, size - 8, 16);
    ctx.fillStyle = '#20111c';
    ctx.fillRect(4, y + 21, size - 8, 8);
    ctx.fillStyle = 'rgba(244, 194, 218, 0.14)';
    ctx.fillRect(4, y + 5, size - 8, 2);

    bCtx.fillStyle = '#bdbdbd';
    bCtx.fillRect(4, y + 5, size - 8, 16);
    bCtx.fillStyle = '#282828';
    bCtx.fillRect(4, y + 21, size - 8, 8);

    rCtx.fillStyle = '#707070';
    rCtx.fillRect(4, y + 5, size - 8, 16);
    rCtx.fillStyle = '#d4d4d4';
    rCtx.fillRect(4, y + 21, size - 8, 8);

    // Subtle diagonal grip ticks across raised slats
    ctx.strokeStyle = 'rgba(235, 190, 212, 0.18)';
    ctx.lineWidth = 2;
    bCtx.strokeStyle = '#efefef';
    bCtx.lineWidth = 2.5;
    for (let x = 16; x < size - 16; x += 32) {
      const flip = ((y / 32 + x / 32) % 2) === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 13 - flip * 4);
      ctx.lineTo(x + 6, y + 13 + flip * 4);
      ctx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(x - 6, y + 13 - flip * 4);
      bCtx.lineTo(x + 6, y + 13 + flip * 4);
      bCtx.stroke();
    }
  }

  // Aerospace panel seam borders + corner rivets
  ctx.strokeStyle = '#1b0d17';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, size - 6, size - 6);
  ctx.strokeStyle = 'rgba(240, 190, 214, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  // Center vertical aisle seam
  ctx.fillStyle = '#1b0d17';
  ctx.fillRect(size / 2 - 3, 0, 6, size);
  ctx.fillStyle = 'rgba(240, 190, 214, 0.22)';
  ctx.fillRect(size / 2 + 4, 0, 2, size);
  bCtx.fillStyle = '#222222';
  bCtx.fillRect(size / 2 - 3, 0, 6, size);

  // Corner & mid-panel metallic rivets
  const rivets = [
    [22, 22], [size - 22, 22], [22, size - 22], [size - 22, size - 22],
    [size / 2 - 20, 22], [size / 2 + 20, 22], [size / 2 - 20, size - 22], [size / 2 + 20, size - 22],
    [22, size / 2], [size - 22, size / 2],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#735068';
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 228, 240, 0.45)';
    ctx.beginPath();
    ctx.arc(rx - 1.5, ry - 1.5, 2, 0, Math.PI * 2);
    ctx.fill();
    bCtx.fillStyle = '#f2f2f2';
    bCtx.beginPath();
    bCtx.arc(rx, ry, 5, 0, Math.PI * 2);
    bCtx.fill();
    rCtx.fillStyle = '#484848';
    rCtx.beginPath();
    rCtx.arc(rx, ry, 5, 0, Math.PI * 2);
    rCtx.fill();
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  configureRepeat(map, 2, 3, maxAnisotropy, true);
  configureRepeat(bumpMap, 2, 3, maxAnisotropy, false);
  configureRepeat(roughnessMap, 2, 3, maxAnisotropy, false);
  return { map, bumpMap, roughnessMap };
}

/**
 * Luxury diamond-quilted stitched upholstery PBR texture for hover-ship seats (neutral albedo so ship seat colors tint cleanly).
 */
export function createShipSeatTextureSet(maxAnisotropy: number): PlaygroundPBRSet {
  const size = 256;
  const step = 64;

  const cMap = document.createElement('canvas');
  cMap.width = cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  // Neutral-bright leather/velvet base so each ship's unique seatColor multiplies crisply
  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#a0a0a0';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9c9c9c';
  rCtx.fillRect(0, 0, size, size);

  // Soft leather micro-grain pores
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = 0.03 + Math.random() * 0.05;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(30,30,30,${a})`;
    ctx.fillRect(x, y, 2, 2);
    rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(200,200,200,0.08)' : 'rgba(110,110,110,0.08)';
    rCtx.fillRect(x, y, 2, 2);
  }

  // Soft puffed cushion dome highlights inside each diamond cell
  for (let gy = -step; gy <= size + step; gy += step) {
    for (let gx = -step; gx <= size + step; gx += step) {
      const cx = gx + step * 0.5;
      const cy = gy + step * 0.5;
      const gMap = ctx.createRadialGradient(cx, cy, 4, cx, cy, step * 0.48);
      gMap.addColorStop(0, 'rgba(255,255,255,0.28)');
      gMap.addColorStop(0.7, 'rgba(255,255,255,0.03)');
      gMap.addColorStop(1, 'rgba(0,0,0,0.16)');
      ctx.fillStyle = gMap;
      ctx.fillRect(cx - step * 0.5, cy - step * 0.5, step, step);

      const gBump = bCtx.createRadialGradient(cx, cy, 4, cx, cy, step * 0.48);
      gBump.addColorStop(0, '#f2f2f2');
      gBump.addColorStop(0.75, '#b8b8b8');
      gBump.addColorStop(1, '#383838');
      bCtx.fillStyle = gBump;
      bCtx.fillRect(cx - step * 0.5, cy - step * 0.5, step, step);

      const gRough = rCtx.createRadialGradient(cx, cy, 4, cx, cy, step * 0.48);
      gRough.addColorStop(0, '#787878');
      gRough.addColorStop(1, '#c8c8c8');
      rCtx.fillStyle = gRough;
      rCtx.fillRect(cx - step * 0.5, cy - step * 0.5, step, step);
    }
  }

  // Deep diamond seam grooves + crisp stitching
  const drawDiagonalSeam = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.strokeStyle = 'rgba(25, 18, 22, 0.52)';
    ctx.lineWidth = 4;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Subtle thread stitches
    ctx.strokeStyle = 'rgba(255, 240, 248, 0.46)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);

    bCtx.strokeStyle = '#181818';
    bCtx.lineWidth = 5;
    bCtx.beginPath();
    bCtx.moveTo(x0, y0);
    bCtx.lineTo(x1, y1);
    bCtx.stroke();

    rCtx.strokeStyle = '#dcdcdc';
    rCtx.lineWidth = 5;
    rCtx.beginPath();
    rCtx.moveTo(x0, y0);
    rCtx.lineTo(x1, y1);
    rCtx.stroke();
  };

  for (let i = -size; i <= size * 2; i += step) {
    drawDiagonalSeam(i, 0, i + size, size);
    drawDiagonalSeam(i, size, i + size, 0);
  }

  // Subtle button tufts at diamond intersections
  for (let y = 0; y <= size; y += step) {
    for (let x = 0; x <= size; x += step) {
      ctx.fillStyle = 'rgba(20, 14, 18, 0.65)';
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = '#0c0c0c';
      bCtx.beginPath();
      bCtx.arc(x, y, 4.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  configureRepeat(map, 1.5, 1.5, maxAnisotropy, true);
  configureRepeat(bumpMap, 1.5, 1.5, maxAnisotropy, false);
  configureRepeat(roughnessMap, 1.5, 1.5, maxAnisotropy, false);
  return { map, bumpMap, roughnessMap };
}

/**
 * Ultra-realistic tileable PBR architectural stucco/plaster wall textures
 * (neutral luminance so house colors like light purple & dark pink tint faithfully).
 */
export function createHouseWallTextures(maxAnisotropy: number): TerrainTextureSet {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const course = (y % 64) < 2 ? -0.10 : 0;
    const brickShift = (Math.floor(y / 64) % 2) * 64;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const nMacro = tileNoise(u, v, 6);
      const nMed = tileNoise(u, v, 20);
      const nFine = tileNoise(u, v, 56);
      const nMicro = tileNoise(u, v, 128);
      const vJoint = ((x + brickShift) % 128) < 2 ? -0.05 : 0;
      const trowel = Math.sin(u * Math.PI * 16 + nMed * 3.5) * 0.035;
      const h = nMacro * 0.34 + nMed * 0.28 + nFine * 0.22 + nMicro * 0.16 + trowel + course + vJoint;
      heightField[y * size + x] = h;

      const shade = 0.80 + (h - 0.5) * 0.32;
      const val = Math.max(115, Math.min(250, Math.round(236 * shade)));
      const idx = (y * size + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = Math.max(110, Math.min(248, val - 2));
      img.data[idx + 2] = Math.max(112, Math.min(250, val));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const rng = createRng(77123);
  for (let i = 0; i < 1200; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const pr = 0.6 + rng() * 1.9;
    ctx.fillStyle =
      rng() > 0.45
        ? `rgba(75, 70, 80, ${0.06 + rng() * 0.09})`
        : `rgba(255, 255, 255, ${0.08 + rng() * 0.10})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineWidth = 0.8;
  for (let i = 0; i < 95; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const ang = (rng() - 0.5) * 0.9;
    const len = 18 + rng() * 44;
    ctx.strokeStyle = `rgba(90, 84, 96, ${0.05 + rng() * 0.07})`;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(
      sx + Math.cos(ang) * len * 0.5,
      sy + Math.sin(ang) * len * 0.5 + (rng() - 0.5) * 8,
      sx + Math.cos(ang) * len,
      sy + Math.sin(ang) * len,
    );
    ctx.stroke();
  }

  const normData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const strength = 3.2;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dX = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dY = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const idx = (y * size + x) * 4;
      normData[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      normData[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      normData[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normData[idx + 3] = 255;

      const h = heightField[y * size + x];
      const roughVal = Math.round(Math.max(175, Math.min(248, 224 - (h - 0.5) * 58)));
      roughData[idx] = roughVal;
      roughData[idx + 1] = roughVal;
      roughData[idx + 2] = roughVal;
      roughData[idx + 3] = 255;
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  const normalMap = new THREE.DataTexture(normData, size, size);
  const roughnessMap = new THREE.DataTexture(roughData, size, size);
  configureRepeat(albedoMap, 4.4, 1.4, maxAnisotropy, true);
  configureRepeat(normalMap, 4.4, 1.4, maxAnisotropy, false);
  configureRepeat(roughnessMap, 4.4, 1.4, maxAnisotropy, false);
  return { albedoMap, normalMap, roughnessMap };
}

/**
 * Dark/medium-dark grayish stone/slate tiled house floor PBR textures.
 */
export function createHouseFloorTextures(maxAnisotropy: number): TerrainTextureSet {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  const tiles = 4;
  const tilePx = size / tiles;
  const rngTile = createRng(44109);
  const tileTint = new Float32Array(tiles * tiles);
  for (let i = 0; i < tiles * tiles; i++) {
    tileTint[i] = 0.86 + rngTile() * 0.28;
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const ty = Math.floor(y / tilePx);
    const ly = y % tilePx;
    const inGroutY = ly < 3 || ly >= tilePx - 2;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const tx = Math.floor(x / tilePx);
      const lx = x % tilePx;
      const inGroutX = lx < 3 || lx >= tilePx - 2;
      const isGrout = inGroutX || inGroutY;

      const nMacro = tileNoise(u, v, 8);
      const nMed = tileNoise(u, v, 24);
      const nFine = tileNoise(u, v, 64);
      const vein = Math.pow(Math.abs(Math.sin((u * 9 + v * 6 + nMed * 1.4) * Math.PI)), 8.0) * 0.14;
      const h = isGrout ? 0.12 : 0.56 + (nMacro - 0.5) * 0.16 + (nMed - 0.5) * 0.12 + (nFine - 0.5) * 0.08 + vein * 0.35;
      heightField[y * size + x] = h;

      const idx = (y * size + x) * 4;
      if (isGrout) {
        img.data[idx] = 48;
        img.data[idx + 1] = 50;
        img.data[idx + 2] = 55;
        img.data[idx + 3] = 255;
      } else {
        const tint = tileTint[ty * tiles + tx];
        const base = (86 + (h - 0.5) * 38) * tint;
        img.data[idx] = Math.max(46, Math.min(138, Math.round(base * 0.96)));
        img.data[idx + 1] = Math.max(48, Math.min(142, Math.round(base * 0.99)));
        img.data[idx + 2] = Math.max(54, Math.min(150, Math.round(base * 1.05)));
        img.data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  const normData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const strength = 3.8;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dX = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dY = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const idx = (y * size + x) * 4;
      normData[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      normData[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      normData[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normData[idx + 3] = 255;

      const h = heightField[y * size + x];
      const roughVal = h < 0.25 ? 242 : Math.round(Math.max(115, Math.min(205, 165 - (h - 0.55) * 85)));
      roughData[idx] = roughVal;
      roughData[idx + 1] = roughVal;
      roughData[idx + 2] = roughVal;
      roughData[idx + 3] = 255;
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  const normalMap = new THREE.DataTexture(normData, size, size);
  const roughnessMap = new THREE.DataTexture(roughData, size, size);
  configureRepeat(albedoMap, 10.0, 8.4, maxAnisotropy, true);
  configureRepeat(normalMap, 10.0, 8.4, maxAnisotropy, false);
  configureRepeat(roughnessMap, 10.0, 8.4, maxAnisotropy, false);
  return { albedoMap, normalMap, roughnessMap };
}

/**
 * Overlapping slate/shingle roof tile PBR textures (neutral so each house's roofColor tints naturally).
 */
export function createHouseRoofTextures(maxAnisotropy: number): TerrainTextureSet {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  const rows = 8;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  const rng = createRng(91827);
  const shingleShade = new Float32Array(rows * cols);
  for (let i = 0; i < rows * cols; i++) shingleShade[i] = 0.80 + rng() * 0.36;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(y / rowH);
    const ly = (y % rowH) / rowH;
    const xOffset = (row % 2) * (colW * 0.5);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sx = (x + xOffset) % size;
      const col = Math.floor(sx / colW);
      const lx = sx % colW;
      const isSeam = lx < 2.5 || lx > colW - 2.5;
      const isOverlapShadow = ly < 0.08;
      const nFine = tileNoise(u, v, 48);
      const nMicro = tileNoise(u, v, 112);

      const slopeH = 0.25 + ly * 0.62;
      const h = (isSeam ? 0.14 : slopeH) + (nFine - 0.5) * 0.12 + (nMicro - 0.5) * 0.08;
      heightField[y * size + x] = h;

      const sTone = shingleShade[row * cols + col];
      let lum = (196 + (nFine - 0.5) * 38) * sTone;
      if (isOverlapShadow) lum *= 0.48;
      else if (ly > 0.88) lum *= 1.09;
      if (isSeam) lum *= 0.42;

      const cVal = Math.max(52, Math.min(242, Math.round(lum)));
      const idx = (y * size + x) * 4;
      img.data[idx] = cVal;
      img.data[idx + 1] = Math.max(48, Math.min(240, cVal - 3));
      img.data[idx + 2] = Math.max(54, Math.min(244, cVal + 2));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const normData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const strength = 4.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dX = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dY = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const idx = (y * size + x) * 4;
      normData[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      normData[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      normData[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normData[idx + 3] = 255;

      const roughVal = Math.round(Math.max(175, Math.min(245, 224 - (heightField[y * size + x] - 0.5) * 44)));
      roughData[idx] = roughVal;
      roughData[idx + 1] = roughVal;
      roughData[idx + 2] = roughVal;
      roughData[idx + 3] = 255;
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  const normalMap = new THREE.DataTexture(normData, size, size);
  const roughnessMap = new THREE.DataTexture(roughData, size, size);
  configureRepeat(albedoMap, 8.0, 4.6, maxAnisotropy, true);
  configureRepeat(normalMap, 8.0, 4.6, maxAnisotropy, false);
  configureRepeat(roughnessMap, 8.0, 4.6, maxAnisotropy, false);
  return { albedoMap, normalMap, roughnessMap };
}

/**
 * Rich varnished walnut hardwood architectural door PBR texture set
 * (plank seams, vertical grain fibers, subtle dark knots, satin roughness).
 */
export function createHouseDoorTextures(maxAnisotropy: number): TerrainTextureSet {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  const planks = 6;
  const plankW = size / planks;
  const rng = createRng(55213);
  const plankTone = new Float32Array(planks);
  const plankPhase = new Float32Array(planks);
  for (let i = 0; i < planks; i++) {
    plankTone[i] = 0.86 + rng() * 0.28;
    plankPhase[i] = rng() * 10;
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pIdx = Math.min(planks - 1, Math.floor(x / plankW));
      const lx = x % plankW;
      const isSeam = lx < 2.5 || lx > plankW - 2.5;
      const phase = plankPhase[pIdx];

      const fiber =
        Math.sin((u * 95 + Math.sin(v * 6.2 + phase) * 1.8) * Math.PI) * 0.5 + 0.5;
      const ring =
        Math.sin((Math.hypot((lx / plankW - 0.5) * 2.2, (v - 0.35 - (pIdx % 3) * 0.2) * 1.1) * 18 + phase)) * 0.5 + 0.5;
      const fine = tileNoise(u, v, 64);
      const grain = fiber * 0.45 + ring * 0.35 + fine * 0.20;
      const h = isSeam ? 0.14 : 0.44 + grain * 0.42;
      heightField[y * size + x] = h;

      const tone = plankTone[pIdx] * (0.78 + grain * 0.34) * (isSeam ? 0.45 : 1.0);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.max(24, Math.min(180, Math.round(108 * tone)));
      img.data[idx + 1] = Math.max(16, Math.min(130, Math.round(68 * tone)));
      img.data[idx + 2] = Math.max(12, Math.min(98, Math.round(46 * tone)));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle dark organic wood knots
  for (let i = 0; i < 6; i++) {
    const kx = rng() * size;
    const ky = rng() * size;
    const rx = 5 + rng() * 6;
    const ry = 10 + rng() * 14;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
    grad.addColorStop(0, 'rgba(28, 16, 10, 0.55)');
    grad.addColorStop(0.55, 'rgba(54, 32, 20, 0.22)');
    grad.addColorStop(1, 'rgba(54, 32, 20, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const normData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const strength = 3.2;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dX = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dY = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const idx = (y * size + x) * 4;
      normData[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      normData[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      normData[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normData[idx + 3] = 255;

      const h = heightField[y * size + x];
      const roughVal = h < 0.25 ? 210 : Math.round(Math.max(105, Math.min(182, 152 - (h - 0.55) * 65)));
      roughData[idx] = roughVal;
      roughData[idx + 1] = roughVal;
      roughData[idx + 2] = roughVal;
      roughData[idx + 3] = 255;
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  const normalMap = new THREE.DataTexture(normData, size, size);
  const roughnessMap = new THREE.DataTexture(roughData, size, size);
  configureRepeat(albedoMap, 1.0, 1.0, maxAnisotropy, true);
  configureRepeat(normalMap, 1.0, 1.0, maxAnisotropy, false);
  configureRepeat(roughnessMap, 1.0, 1.0, maxAnisotropy, false);
  return { albedoMap, normalMap, roughnessMap };
}



