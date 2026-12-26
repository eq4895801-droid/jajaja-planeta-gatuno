import * as THREE from 'three';
import { createRng } from '../shared/planetMath';
import type {
  UnicornBehaviorState,
  UnicornCoatPattern,
  UnicornCoatTextureStyle,
  UnicornColors,
  UnicornDNA,
} from '../shared/unicornGenetics';

export interface UnicornLegRig {
  isFront: boolean;
  side: -1 | 1; // +1 = left (+X), -1 = right (-X)
  upperPivot: THREE.Group;
  lowerPivot: THREE.Group;
  pasternPivot: THREE.Group;
}

export interface UnicornAnimState {
  gaitPhase: number;
  grazeBlend: number;
  restBlend: number;
  blinkTimer: number;
  blinkProgress: number;
  earTimer: number;
  earTargetL: number;
  earTargetR: number;
  lastPregnancyStep: number;
  lastHoofPhase: number;
  headLookYaw: number;
}

export interface UnicornRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  saddleAnchor: THREE.Object3D; // Exact flush riding seat right behind the withers
  torsoMesh: THREE.Mesh;
  torsoBasePositions: Float32Array;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  hornMesh: THREE.Mesh;
  earLeft: THREE.Group;
  earRight: THREE.Group;
  eyelidLeft: THREE.Mesh;
  eyelidRight: THREE.Mesh;
  legs: UnicornLegRig[];
  tailSegments: THREE.Group[];
  maneLocks: THREE.Group[];
  contactShadow: THREE.Mesh;
  dna: UnicornDNA;
  animState: UnicornAnimState;
  dispose: () => void;
}

// =========================================================================
// 1. DISTINCT PER-UNICORN PBR COAT (ALBEDO + TANGENT NORMAL + ROUGHNESS)
// =========================================================================
function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 200,
    Number.isFinite(g) ? g : 192,
    Number.isFinite(b) ? b : 185,
  ];
}

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

interface CoatStyleParams {
  strands: number;
  lenMin: number;
  lenMax: number;
  width: number;
  wave: number;
  roughBase: number;
  sheen: number;
  normalStrength: number;
  glossyVar: number;
}

function getCoatStyleParams(style: UnicornCoatTextureStyle): CoatStyleParams {
  switch (style) {
    case 'velvet_short':
      return { strands: 18000, lenMin: 3, lenMax: 6, width: 0.72, wave: 0.4, roughBase: 0.72, sheen: 0.76, normalStrength: 1.5, glossyVar: 0.08 };
    case 'silk_satin':
      return { strands: 15500, lenMin: 6, lenMax: 12, width: 0.68, wave: 0.8, roughBase: 0.44, sheen: 0.82, normalStrength: 1.9, glossyVar: 0.14 };
    case 'coarse_wild':
      return { strands: 12500, lenMin: 8, lenMax: 16, width: 1.15, wave: 2.3, roughBase: 0.80, sheen: 0.35, normalStrength: 2.8, glossyVar: 0.12 };
    case 'wavy_plush':
      return { strands: 14000, lenMin: 7, lenMax: 13, width: 0.96, wave: 3.4, roughBase: 0.76, sheen: 0.62, normalStrength: 2.4, glossyVar: 0.10 };
    case 'frost_gloss':
      return { strands: 16500, lenMin: 5, lenMax: 10, width: 0.76, wave: 1.1, roughBase: 0.50, sheen: 0.90, normalStrength: 1.7, glossyVar: 0.16 };
    case 'pearled_fine':
    default:
      return { strands: 17000, lenMin: 4, lenMax: 8, width: 0.65, wave: 0.6, roughBase: 0.48, sheen: 0.88, normalStrength: 1.6, glossyVar: 0.12 };
  }
}

function buildNormalFromHeightCanvas(heightCanvas: HTMLCanvasElement, strength: number): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  const sample = (x: number, y: number): number => {
    const sx = ((x % w) + w) % w;
    const sy = ((y % h) + h) % h;
    return src[(sy * w + sx) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const i = (y * w + x) * 4;
      out[i] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createUnicornCoatTextures(
  colors: UnicornColors,
  pattern: UnicornCoatPattern,
  style: UnicornCoatTextureStyle,
  seed: number,
  maxAnisotropy: number,
): {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  styleParams: CoatStyleParams;
} {
  const size = 512;
  const rng = createRng(seed ^ 0x51a7c3);
  const sp = getCoatStyleParams(style);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const cPrim = hexToRgb(colors.coatPrimary);
  const cSec = hexToRgb(colors.coatSecondary);
  const cDap = hexToRgb(colors.coatDapple);

  // Soft anatomical coat shading: warmer/brighter flanks & belly, deeper dorsal muscle line
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0.0, rgba(cSec, 1));
  bg.addColorStop(0.18, rgba(cPrim, 1));
  bg.addColorStop(0.52, rgba(cPrim, 1));
  bg.addColorStop(0.84, rgba(cPrim, 1));
  bg.addColorStop(1.0, rgba(cSec, 1));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#7e7e7e';
  hCtx.fillRect(0, 0, size, size);

  const rBaseByte = Math.round(sp.roughBase * 255);
  rCtx.fillStyle = `rgb(${rBaseByte},${rBaseByte},${rBaseByte})`;
  rCtx.fillRect(0, 0, size, size);

  // Subtle dorsal stripe & muscular contour sheen
  const backGrad = ctx.createLinearGradient(0, size * 0.34, 0, size * 0.66);
  backGrad.addColorStop(0, rgba(cDap, 0));
  backGrad.addColorStop(0.5, rgba(cDap, 0.24));
  backGrad.addColorStop(1, rgba(cDap, 0));
  ctx.fillStyle = backGrad;
  ctx.fillRect(0, 0, size, size);

  // Distinct coat markings per unicorn
  if (pattern === 'dappled') {
    for (let i = 0; i < 82; i++) {
      const cx = rng() * size;
      const cy = size * (0.14 + rng() * 0.72);
      const rx = 12 + rng() * 24;
      const ry = rx * (0.65 + rng() * 0.3);
      const g = ctx.createRadialGradient(cx, cy, rx * 0.18, cx, cy, rx);
      g.addColorStop(0, rgba(cSec, 0.42));
      g.addColorStop(0.62, rgba(cDap, 0.36));
      g.addColorStop(1, rgba(cDap, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'pinto') {
    for (let i = 0; i < 9; i++) {
      const cx = rng() * size;
      const cy = size * (0.12 + rng() * 0.76);
      const rx = 42 + rng() * 88;
      const ry = 32 + rng() * 68;
      const g = ctx.createRadialGradient(cx, cy, rx * 0.36, cx, cy, rx);
      g.addColorStop(0, rgba(cSec, 0.96));
      g.addColorStop(0.80, rgba(cSec, 0.88));
      g.addColorStop(1, rgba(cSec, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'roan') {
    for (let i = 0; i < 4800; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const len = 4 + rng() * 9;
      ctx.strokeStyle = rgba(cSec, 0.24 + rng() * 0.34);
      ctx.lineWidth = 0.75 + rng() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (rng() - 0.5) * 2.4);
      ctx.stroke();
    }
  } else if (pattern === 'appaloosa') {
    const blanket = ctx.createRadialGradient(size * 0.16, size * 0.5, 16, size * 0.16, size * 0.5, 185);
    blanket.addColorStop(0, rgba(cSec, 0.88));
    blanket.addColorStop(0.72, rgba(cSec, 0.48));
    blanket.addColorStop(1, rgba(cSec, 0));
    ctx.fillStyle = blanket;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 58; i++) {
      const cx = rng() * size * 0.86;
      const cy = size * (0.16 + rng() * 0.68);
      const r = 4 + rng() * 11;
      ctx.fillStyle = rgba(cDap, 0.62 + rng() * 0.30);
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.28, r * 0.84, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'blaze_socks') {
    // Rich sunlit highlights along shoulder/ribcage with warm soft undertone
    for (let i = 0; i < 24; i++) {
      const cx = rng() * size;
      const cy = size * (0.28 + rng() * 0.44);
      const r = 28 + rng() * 52;
      const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      g.addColorStop(0, rgba(cSec, 0.16));
      g.addColorStop(1, rgba(cSec, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Distinct style-driven directional fur grain across albedo, height & roughness maps!
  for (let i = 0; i < sp.strands; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = sp.lenMin + rng() * (sp.lenMax - sp.lenMin);
    const waveY = (rng() - 0.5) * sp.wave;
    const curveY = (rng() - 0.5) * sp.wave * 0.85;
    const shade = rng();

    if (shade < 0.42) {
      ctx.strokeStyle = rgba(cSec, 0.11 + rng() * 0.13);
      hCtx.strokeStyle = `rgba(182,182,182,${0.26 + rng() * 0.25})`;
      const rg = Math.max(40, Math.round((sp.roughBase - sp.glossyVar) * 255));
      rCtx.strokeStyle = `rgba(${rg},${rg},${rg},0.28)`;
    } else if (shade < 0.80) {
      ctx.strokeStyle = rgba(cDap, 0.09 + rng() * 0.12);
      hCtx.strokeStyle = `rgba(88,88,88,${0.24 + rng() * 0.22})`;
      const rg = Math.min(248, Math.round((sp.roughBase + sp.glossyVar) * 255));
      rCtx.strokeStyle = `rgba(${rg},${rg},${rg},0.24)`;
    } else {
      ctx.strokeStyle = rgba(cPrim, 0.22);
      hCtx.strokeStyle = 'rgba(136,136,136,0.22)';
      rCtx.strokeStyle = `rgba(${rBaseByte},${rBaseByte},${rBaseByte},0.2)`;
    }

    const lw = sp.width * (0.72 + rng() * 0.55);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y + curveY, x + len, y + waveY);
    ctx.stroke();

    hCtx.lineWidth = lw;
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.quadraticCurveTo(x + len * 0.5, y + curveY, x + len, y + waveY);
    hCtx.stroke();

    if (i % 2 === 0) {
      rCtx.lineWidth = lw * 1.1;
      rCtx.beginPath();
      rCtx.moveTo(x, y);
      rCtx.lineTo(x + len, y + waveY);
      rCtx.stroke();
    }
  }

  const albedoMap = new THREE.CanvasTexture(canvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.anisotropy = Math.min(8, maxAnisotropy);

  const normalMap = buildNormalFromHeightCanvas(hCanvas, sp.normalStrength);
  normalMap.anisotropy = Math.min(4, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = Math.min(4, maxAnisotropy);

  return { albedoMap, normalMap, roughnessMap, styleParams: sp };
}

function createUnicornHairTexture(
  primaryHex: string,
  secondaryHex: string,
  seed: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const rng = createRng(seed ^ 0x99d17);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const p = hexToRgb(primaryHex);
  const s = hexToRgb(secondaryHex);

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rgba(p, 1));
  g.addColorStop(0.52, rgba(p, 1));
  g.addColorStop(1, rgba(s, 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 520; i++) {
    const x = rng() * w;
    const isLight = rng() < 0.44;
    ctx.strokeStyle = isLight ? rgba(s, 0.34 + rng() * 0.42) : rgba(p, 0.30 + rng() * 0.42);
    ctx.lineWidth = 0.8 + rng() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const sway = (rng() - 0.5) * 16;
    ctx.bezierCurveTo(x + sway, h * 0.33, x - sway * 0.7, h * 0.66, x + sway * 0.3, h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createUnicornEyeTexture(irisHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const [ir, ig, ib] = hexToRgb(irisHex);

  ctx.fillStyle = '#181312';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.47);
  grad.addColorStop(0, '#09080c');
  grad.addColorStop(0.24, '#0c0b10');
  grad.addColorStop(0.32, `rgb(${Math.min(255, ir + 26)},${Math.min(255, ig + 26)},${Math.min(255, ib + 26)})`);
  grad.addColorStop(0.75, `rgb(${ir},${ig},${ib})`);
  grad.addColorStop(0.95, `rgb(${Math.floor(ir * 0.32)},${Math.floor(ig * 0.32)},${Math.floor(ib * 0.32)})`);
  grad.addColorStop(1, '#120e0e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.47, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#08060a';
  ctx.beginPath();
  ctx.ellipse(cx, cy, size * 0.24, size * 0.145, 0, 0, Math.PI * 2);
  ctx.fill();

  const hl = ctx.createRadialGradient(cx - 26, cy - 28, 3, cx - 26, cy - 28, 22);
  hl.addColorStop(0, 'rgba(255,255,255,0.94)');
  hl.addColorStop(0.5, 'rgba(240,248,255,0.42)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.arc(cx - 26, cy - 28, 22, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createUnicornHornTexture(baseHex: string, tipHex: string): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const b = hexToRgb(baseHex);
  const t = hexToRgb(tipHex);
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0, rgba(b, 1));
  grad.addColorStop(0.65, rgba([
    Math.round((b[0] + t[0]) * 0.5),
    Math.round((b[1] + t[1]) * 0.5),
    Math.round((b[2] + t[2]) * 0.5),
  ], 1));
  grad.addColorStop(1, rgba(t, 1));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 20) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, y, w, 4);
    ctx.fillStyle = 'rgba(130,115,105,0.14)';
    ctx.fillRect(0, y + 6, w, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =========================================================================
// 2. SEAMLESS ANATOMICAL LOFTED BUFFER GEOMETRY (100% OUTWARD NORMALS!)
// =========================================================================
interface CrossSection {
  center: [number, number, number];
  rx: number;
  ryTop: number;
  ryBot: number;
  pinchTop?: number;
  pinchBot?: number;
}

function buildLoftedGeometry(sections: CrossSection[], radialSegs: number): THREE.BufferGeometry {
  const rows = sections.length;
  const cols = radialSegs + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  for (let i = 0; i < rows; i++) {
    const s = sections[i];
    const u = i / Math.max(1, rows - 1);
    const pTop = s.pinchTop ?? 1.0;
    const pBot = s.pinchBot ?? 1.0;
    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const isTop = sinT >= 0;
      const ry = isTop ? s.ryTop : s.ryBot;
      const xPinch = isTop ? Math.pow(Math.abs(cosT), pTop) : Math.pow(Math.abs(cosT), pBot);
      const sx = (cosT >= 0 ? 1 : -1) * xPinch * s.rx;
      const sy = sinT * ry;
      const idx = i * cols + j;
      positions[idx * 3] = s.center[0] + sx;
      positions[idx * 3 + 1] = s.center[1] + sy;
      positions[idx * 3 + 2] = s.center[2];
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface SpineRing {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  ry: number;
  ridgeTop?: number;
}

/**
 * True perpendicular parallel-transport loft along any curve in the Y-Z plane!
 * Guarantees ZERO pinched/flattened rings and 100% OUTWARD-facing normals.
 * Returns both the BufferGeometry and the exact dorsal crest surface points (for seamless mane roots!).
 */
function buildPerpendicularSpineLoft(
  rings: SpineRing[],
  radialSegs: number,
): { geo: THREE.BufferGeometry; dorsalPts: THREE.Vector3[]; tangents: THREE.Vector3[] } {
  const rows = rings.length;
  const cols = radialSegs + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];
  const dorsalPts: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];

  for (let i = 0; i < rows; i++) {
    const r = rings[i];
    const prev = rings[Math.max(0, i - 1)];
    const next = rings[Math.min(rows - 1, i + 1)];
    // Curve tangent T in Y-Z plane
    let ty = next.cy - prev.cy;
    let tz = next.cz - prev.cz;
    const tLen = Math.hypot(ty, tz) || 1;
    ty /= tLen;
    tz /= tLen;
    tangents.push(new THREE.Vector3(0, ty, tz));

    // Normal N = T × (+X) = (0, tz, -ty) points cleanly toward the DORSAL/BACK side!
    // Check: when neck goes UP+FORWARD (ty=+0.8, tz=+0.6), N = (0, +0.6, -0.8) = UP & BACK (exact crest!)
    // Check: when head goes FORWARD+DOWN (ty=-0.5, tz=+0.86), N = (0, +0.86, +0.5) = UP & FORWARD (exact nasal bridge!)
    const ny = tz;
    const nz = -ty;
    const ridge = r.ridgeTop ?? 0;
    const u = i / Math.max(1, rows - 1);

    dorsalPts.push(new THREE.Vector3(
      r.cx,
      r.cy + ny * (r.ry + ridge),
      r.cz + nz * (r.ry + ridge),
    ));

    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const th = v * Math.PI * 2;
      const lx = Math.cos(th) * r.rx;
      const sinT = Math.sin(th);
      const extraRidge = ridge > 0 && sinT > 0 ? Math.pow(sinT, 2.5) * ridge : 0;
      const ln = sinT * r.ry + extraRidge;
      const idx = i * cols + j;
      positions[idx * 3] = r.cx + lx;
      positions[idx * 3 + 1] = r.cy + ny * ln;
      positions[idx * 3 + 2] = r.cz + nz * ln;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  // Verify outward winding at θ=0 (+X): dV = +N, dU = +T, dV × dU = N × T = (T × X) × T = +X!
  // So triangle (a, d, b) yields outward normal!
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, dorsalPts, tangents };
}

function buildTaperedLimbGeo(
  profile: Array<{ t: number; rx: number; rz: number; offZ?: number }>,
  radialSegs = 14,
): THREE.BufferGeometry {
  const rows = profile.length;
  const cols = radialSegs + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  for (let i = 0; i < rows; i++) {
    const p = profile[i];
    const oz = p.offZ ?? 0;
    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const th = v * Math.PI * 2;
      const idx = i * cols + j;
      positions[idx * 3] = Math.cos(th) * p.rx;
      positions[idx * 3 + 1] = -p.t;
      positions[idx * 3 + 2] = oz + Math.sin(th) * p.rz;
      uvs[idx * 2] = i / Math.max(1, rows - 1);
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSpiralHornGeo(length: number, baseRadius: number, turns: number): THREE.BufferGeometry {
  const segsY = 28;
  const segsR = 16;
  const cols = segsR + 1;
  const positions = new Float32Array((segsY + 1) * cols * 3);
  const uvs = new Float32Array((segsY + 1) * cols * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segsY; i++) {
    const t = i / segsY;
    const y = t * length;
    const taper = Math.pow(1 - t, 1.08);
    const baseR = Math.max(0.004, baseRadius * taper);
    const ridgeFade = Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5) * (1 - t * 0.72);
    for (let j = 0; j <= segsR; j++) {
      const v = j / segsR;
      const theta = v * Math.PI * 2;
      const spiral = Math.sin(theta * 2 + t * turns * Math.PI * 2);
      const r = baseR * (1 + spiral * 0.16 * ridgeFade);
      const idx = i * cols + j;
      positions[idx * 3] = Math.cos(theta) * r;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = Math.sin(theta) * r;
      uvs[idx * 2] = v;
      uvs[idx * 2 + 1] = t;
    }
  }

  for (let i = 0; i < segsY; i++) {
    for (let j = 0; j < segsR; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildEquineEarGeo(length: number): THREE.BufferGeometry {
  const rows = 9;
  const cols = 12;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const width = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.082 + (1 - t) * 0.028;
    const depth = (1 - t * 0.85) * 0.044;
    const curveZ = Math.sin(t * Math.PI * 0.65) * 0.022;
    const y = t * length;
    for (let j = 0; j < cols; j++) {
      const v = j / (cols - 1);
      const th = v * Math.PI * 2;
      const lx = Math.cos(th) * width;
      const lz = Math.sin(th) * depth - (Math.sin(th) > 0 ? 0.013 * Math.sin(t * Math.PI) : 0);
      const idx = i * cols + j;
      positions[idx * 3] = lx;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = lz + curveZ;
      uvs[idx * 2] = v;
      uvs[idx * 2 + 1] = t;
    }
  }

  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildHairLockGeo(len: number, width: number, thick: number, curveZ: number, waveAmp: number): THREE.BufferGeometry {
  const segs = 9;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(new THREE.Vector3(
      Math.sin(t * Math.PI * 1.35) * waveAmp,
      -t * len,
      curveZ * t * t,
    ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, segs + 2, 1.0, 7, false);
  const pos = tube.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(-y / Math.max(0.01, len), 0, 1);
    const taper = Math.max(0.08, (1 - t * 0.90) * (0.85 + Math.sin(t * Math.PI) * 0.25));
    const c = curve.getPoint(t);
    const dx = pos.getX(i) - c.x;
    const dy = pos.getY(i) - c.y;
    const dz = pos.getZ(i) - c.z;
    pos.setXYZ(i, c.x + dx * width * taper, c.y + dy * thick * taper, c.z + dz * thick * 1.3 * taper);
  }
  tube.computeVertexNormals();
  return tube;
}

function buildEquineHoofGeo(radiusTop: number, height: number): THREE.BufferGeometry {
  const profile = [
    { t: -0.02, rx: radiusTop * 0.96, rz: radiusTop * 1.00, offZ: 0.0 },
    { t: 0.0, rx: radiusTop * 1.02, rz: radiusTop * 1.08, offZ: 0.0 },
    { t: height * 0.35, rx: radiusTop * 1.12, rz: radiusTop * 1.24, offZ: 0.02 },
    { t: height * 0.85, rx: radiusTop * 1.28, rz: radiusTop * 1.40, offZ: 0.045 },
    { t: height, rx: radiusTop * 1.28, rz: radiusTop * 1.40, offZ: 0.045 },
    { t: height, rx: 0.002, rz: 0.002, offZ: 0.02 },
  ];
  return buildTaperedLimbGeo(profile, 14);
}

// =========================================================================
// 3. REAL UNDER-THE-SKIN PREGNANCY BELLY DEFORMATION
// =========================================================================
function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function applyUnicornPregnancyBelly(rig: UnicornRig, progress: number): void {
  const p = Math.max(0, Math.min(1, progress));
  const step = Math.round(p * 120) / 120;
  if (Math.abs(step - rig.animState.lastPregnancyStep) < 0.005) return;
  rig.animState.lastPregnancyStep = step;

  const geo = rig.torsoMesh.geometry as THREE.BufferGeometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const base = rig.torsoBasePositions;
  const bulge = smoothstep(0.04, 1.0, step);

  if (bulge < 0.001) {
    posAttr.array.set(base);
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    return;
  }

  const spineCenterY = 2.15;
  const bellyCenterZ = -0.18;
  const girth = rig.dna.morphology.bodyGirth;

  for (let i = 0; i < posAttr.count; i++) {
    const bx = base[i * 3];
    const by = base[i * 3 + 1];
    const bz = base[i * 3 + 2];

    const dz = (bz - bellyCenterZ) / (0.58 * rig.dna.morphology.bodyLength);
    const gz = Math.exp(-dz * dz);
    if (gz < 0.015) {
      posAttr.setXYZ(i, bx, by, bz);
      continue;
    }

    const relY = by - spineCenterY;
    const lowerMask = smoothstep(0.24, -0.22, relY);
    if (lowerMask < 0.01) {
      posAttr.setXYZ(i, bx, by, bz);
      continue;
    }

    const sideSign = bx >= 0 ? 1 : -1;
    const xAbs = Math.abs(bx);
    const sideFactor = smoothstep(0.04, 0.36 * girth, xAbs);
    const sideSwell = sideSign * sideFactor * 0.27 * girth * gz * lowerMask * bulge;
    const underFactor = smoothstep(0.04, -0.52, relY);
    const dropY = -0.34 * gz * underFactor * bulge;
    const roundZ = (bz - bellyCenterZ) * 0.09 * gz * lowerMask * bulge;

    posAttr.setXYZ(i, bx + sideSwell, by + dropY, bz + roundZ);
  }

  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

// =========================================================================
// 4. MAIN SEAMLESS REALISTIC UNICORN RIG BUILDER
// =========================================================================
export function buildUnicornRig(dna: UnicornDNA, maxAnisotropy = 4): UnicornRig {
  const m = dna.morphology;
  const c = dna.colors;
  const isMale = dna.gender === 'male';
  const texStyle: UnicornCoatTextureStyle = dna.coatTextureStyle || (isMale ? 'silk_satin' : 'pearled_fine');

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Distinct Per-Unicorn PBR Coat Set (albedo + tangent normalMap + roughnessMap)
  const coatTex = createUnicornCoatTextures(c, dna.pattern, texStyle, dna.patternSeed, maxAnisotropy);
  track(coatTex.albedoMap);
  track(coatTex.normalMap);
  track(coatTex.roughnessMap);

  const coatMat = track(new THREE.MeshPhysicalMaterial({
    map: coatTex.albedoMap,
    normalMap: coatTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: coatTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    sheen: coatTex.styleParams.sheen,
    sheenRoughness: 0.44,
    sheenColor: new THREE.Color(c.coatSecondary).lerp(new THREE.Color('#fffaf2'), 0.35),
  }));

  const hoofMat = track(new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(c.hooves),
    roughness: 0.28,
    metalness: 0.05,
    clearcoat: 0.48,
    clearcoatRoughness: 0.22,
  }));

  const maneTex = track(createUnicornHairTexture(c.manePrimary, c.maneSecondary, dna.seed, maxAnisotropy));
  const tailTex = track(createUnicornHairTexture(c.tailPrimary, c.tailSecondary, dna.seed + 77, maxAnisotropy));
  const maneMat = track(new THREE.MeshPhysicalMaterial({
    map: maneTex,
    roughness: 0.42,
    metalness: 0.04,
    sheen: 0.74,
    sheenRoughness: 0.34,
    sheenColor: new THREE.Color(c.maneSecondary),
  }));
  const tailMat = track(new THREE.MeshPhysicalMaterial({
    map: tailTex,
    roughness: 0.42,
    metalness: 0.04,
    sheen: 0.74,
    sheenRoughness: 0.34,
    sheenColor: new THREE.Color(c.tailSecondary),
  }));
  const fluffMat = track(new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(c.coatSecondary).lerp(new THREE.Color(c.maneSecondary), 0.35),
    roughness: 0.58,
    metalness: 0.0,
    sheen: 0.65,
  }));

  const hornTex = track(createUnicornHornTexture(c.hornBase, c.hornTip));
  const hornMat = track(new THREE.MeshPhysicalMaterial({
    map: hornTex,
    roughness: 0.16,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.10,
    iridescence: 0.65,
    iridescenceIOR: 1.38,
    emissive: new THREE.Color(c.hornTip),
    emissiveIntensity: 0.10,
  }));

  const eyeTex = track(createUnicornEyeTexture(c.eyes));
  const eyeMat = track(new THREE.MeshStandardMaterial({
    map: eyeTex,
    roughness: 0.14,
    metalness: 0.0,
  }));
  const corneaMat = track(new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.22,
    roughness: 0.04,
    clearcoat: 1.0,
    depthWrite: false,
  }));
  const eyelidMat = track(new THREE.MeshStandardMaterial({
    color: new THREE.Color(c.muzzle).lerp(new THREE.Color(c.coatPrimary), 0.45),
    roughness: 0.74,
  }));

  // --- A. CONTINUOUS SCULPTED EQUINE TORSO ---
  const bL = m.bodyLength;
  const g = m.bodyGirth;
  const cb = m.chestBreadth;
  const hipR = 0.44 * g;
  const barrelR = 0.46 * g;
  const chestR = 0.43 * cb;

  const torsoSections: CrossSection[] = [
    { center: [0, 2.18, -1.32 * bL], rx: 0.015, ryTop: 0.015, ryBot: 0.015 },
    { center: [0, 2.20, -1.22 * bL], rx: hipR * 0.68, ryTop: 0.28, ryBot: 0.30 },
    { center: [0, 2.22, -1.02 * bL], rx: hipR * 0.96, ryTop: 0.42, ryBot: 0.48 },
    { center: [0, 2.24, -0.78 * bL], rx: hipR * 1.02, ryTop: 0.46, ryBot: 0.50, pinchTop: 1.08 },
    { center: [0, 2.19, -0.46 * bL], rx: barrelR * 0.89, ryTop: 0.40, ryBot: 0.48, pinchTop: 1.05 },
    { center: [0, 2.16, -0.10 * bL], rx: barrelR * 0.98, ryTop: 0.44, ryBot: 0.55 },
    { center: [0, 2.15, 0.28 * bL], rx: barrelR * 1.02, ryTop: 0.47, ryBot: 0.56 },
    { center: [0, 2.20, 0.66 * bL], rx: chestR * 0.98, ryTop: 0.53, ryBot: 0.55, pinchTop: 1.15 },
    { center: [0, 2.18, 0.96 * bL], rx: chestR * 0.88, ryTop: 0.45, ryBot: 0.51 },
    { center: [0, 2.13, 1.16 * bL], rx: chestR * 0.62, ryTop: 0.30, ryBot: 0.36 },
    { center: [0, 2.11, 1.26 * bL], rx: 0.015, ryTop: 0.015, ryBot: 0.015 },
  ];

  const torsoGeo = track(buildLoftedGeometry(torsoSections, 26));
  const torsoBasePositions = new Float32Array((torsoGeo.attributes.position as THREE.BufferAttribute).array);
  const torsoMesh = new THREE.Mesh(torsoGeo, coatMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);

  // Flush riding seat anchor right behind the withers on the sculpted back!
  const saddleAnchor = new THREE.Object3D();
  saddleAnchor.position.set(0, 2.62, 0.14 * bL);
  bodyGroup.add(saddleAnchor);

  // --- B. SEAMLESS PERPENDICULAR-LOFTED ARCHED NECK & CREST-ROOTED MANE ---
  const neckPivot = new THREE.Group();
  // Embedded deeply inside chest/withers so grazing never exposes any gap or seam!
  neckPivot.position.set(0, 2.16, 0.72 * bL);
  bodyGroup.add(neckPivot);

  const nL = m.neckLength;
  const nT = m.neckThickness;
  const arch = m.neckArch;
  const crestBonus = isMale ? 0.085 : 0.025;

  const neckRings: SpineRing[] = [
    { cx: 0, cy: -0.06, cz: -0.08, rx: 0.33 * cb, ry: 0.40 * cb },
    { cx: 0, cy: 0.16 * nL, cz: 0.10 * nL, rx: 0.28 * nT, ry: 0.34 * nT, ridgeTop: crestBonus * 0.7 },
    { cx: 0, cy: 0.42 * nL, cz: 0.26 * nL, rx: 0.23 * nT, ry: 0.28 * nT, ridgeTop: crestBonus * 1.2 },
    { cx: 0, cy: 0.68 * nL, cz: 0.40 * nL + 0.04 * arch, rx: 0.19 * nT, ry: 0.24 * nT, ridgeTop: crestBonus * 1.1 },
    { cx: 0, cy: 0.92 * nL, cz: 0.54 * nL + 0.03 * arch, rx: 0.155 * nT, ry: 0.19 * nT, ridgeTop: crestBonus * 0.5 },
    { cx: 0, cy: 1.10 * nL, cz: 0.66 * nL, rx: 0.135 * m.headWidth, ry: 0.165 * m.headWidth },
    { cx: 0, cy: 1.18 * nL, cz: 0.71 * nL, rx: 0.095 * m.headWidth, ry: 0.115 * m.headWidth },
  ];
  const neckBuild = buildPerpendicularSpineLoft(neckRings, 20);
  const neckGeo = track(neckBuild.geo);
  const neckMesh = new THREE.Mesh(neckGeo, coatMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckPivot.add(neckMesh);

  // Flowing mane locks rooted DIRECTLY inside the exact dorsal crest curve (zero floating gaps!)
  const maneLocks: THREE.Group[] = [];
  const lockCount = 11;
  for (let i = 0; i < lockCount; i++) {
    const t = i / (lockCount - 1);
    const fIdx = t * (neckBuild.dorsalPts.length - 1);
    const lo = Math.floor(fIdx);
    const hi = Math.min(neckBuild.dorsalPts.length - 1, lo + 1);
    const frac = fIdx - lo;
    const pCrest = new THREE.Vector3().lerpVectors(neckBuild.dorsalPts[lo], neckBuild.dorsalPts[hi], frac);

    const lockG = new THREE.Group();
    // Embed root 0.04m inside the crest ridge
    lockG.position.set(0.015, pCrest.y - 0.04, pCrest.z - 0.02);
    const lockLen = (0.48 + 0.28 * Math.sin(t * Math.PI)) * m.maneVolume;
    const lockGeo = track(buildHairLockGeo(lockLen, 0.074 * m.maneVolume, 0.056, -0.10 - t * 0.08, 0.024 * (i % 2 === 0 ? 1 : -1)));
    const lockMesh = new THREE.Mesh(lockGeo, maneMat);
    // Drape gracefully off the neck side naturally (like a groomed stallion/mare mane)
    lockMesh.rotation.z = (i % 5 === 0 ? -0.24 : 0.26);
    lockMesh.rotation.x = 0.24;
    lockMesh.castShadow = true;
    lockG.add(lockMesh);
    neckPivot.add(lockG);
    maneLocks.push(lockG);
  }

  // --- C. SCULPTED PERPENDICULAR-LOFTED EQUINE HEAD, RECESSED EYES, INTEGRATED MUZZLE & HORN ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.12 * nL, 0.67 * nL);
  neckPivot.add(headPivot);

  const hL = m.headLength;
  const hW = m.headWidth;
  // Integrated head + graceful dish + flared soft muzzle (NO protruding ball!)
  const headRings: SpineRing[] = [
    { cx: 0, cy: 0.08, cz: -0.14, rx: 0.015, ry: 0.015 },
    { cx: 0, cy: 0.08, cz: -0.05, rx: 0.16 * hW, ry: 0.185 * hW }, // poll overlapping top of neck
    { cx: 0, cy: 0.03, cz: 0.10 * hL, rx: 0.182 * hW, ry: 0.205 * hW }, // cheek/jowl
    { cx: 0, cy: -0.06 * hL, cz: 0.26 * hL, rx: 0.148 * hW, ry: 0.16 * hW }, // brow/eye socket plane
    { cx: 0, cy: -0.18 * hL, cz: 0.44 * hL, rx: 0.114 * hW, ry: 0.125 * hW }, // refined nasal bridge
    { cx: 0, cy: -0.28 * hL, cz: 0.59 * hL, rx: 0.105 * hW, ry: 0.112 * hW }, // soft flared muzzle
    { cx: 0, cy: -0.32 * hL, cz: 0.65 * hL, rx: 0.078 * hW, ry: 0.082 * hW }, // rounded chin/lips
    { cx: 0, cy: -0.335 * hL, cz: 0.675 * hL, rx: 0.015, ry: 0.015 },
  ];
  const headBuild = buildPerpendicularSpineLoft(headRings, 18);
  const headGeo = track(headBuild.geo);
  const headMesh = new THREE.Mesh(headGeo, coatMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  // Flush sculpted nostrils tucked gently inside the muzzle contour
  const nostrilGeo = track(new THREE.SphereGeometry(0.022 * hW, 8, 6));
  const nostrilMat = track(new THREE.MeshStandardMaterial({ color: 0x1e1615, roughness: 0.55 }));
  for (const sx of [-1, 1]) {
    const n = new THREE.Mesh(nostrilGeo, nostrilMat);
    n.scale.set(0.55, 1.0, 1.25);
    n.position.set(sx * 0.074 * hW, -0.265 * hL, 0.615 * hL);
    headPivot.add(n);
  }

  // Soulful recessed equine eyes seated snugly inside skull surface (ZERO bug-eye protrusion!)
  const eyeGeo = track(new THREE.SphereGeometry(0.052 * hW, 14, 12));
  const corneaGeo = track(new THREE.SphereGeometry(0.055 * hW, 12, 10));
  const lidGeo = track(new THREE.SphereGeometry(0.058 * hW, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52));
  let eyelidLeft!: THREE.Mesh;
  let eyelidRight!: THREE.Mesh;
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.scale.set(0.68, 0.94, 1.02);
    eye.position.set(sx * 0.128 * hW, 0.015 * hL, 0.215 * hL);
    eye.rotation.y = sx * 0.88;
    headPivot.add(eye);

    const cor = new THREE.Mesh(corneaGeo, corneaMat);
    cor.scale.copy(eye.scale);
    cor.position.copy(eye.position);
    cor.rotation.copy(eye.rotation);
    headPivot.add(cor);

    const lid = new THREE.Mesh(lidGeo, eyelidMat);
    lid.scale.copy(eye.scale);
    lid.position.copy(eye.position);
    lid.rotation.y = eye.rotation.y;
    lid.rotation.x = -Math.PI * 0.55;
    headPivot.add(lid);
    if (sx === 1) eyelidLeft = lid;
    else eyelidRight = lid;
  }

  // Concave sculpted equine ears embedded smoothly into upper poll
  const earGeo = track(buildEquineEarGeo(0.28 * m.earLength));
  const earLeft = new THREE.Group();
  earLeft.position.set(0.095 * hW, 0.14, 0.01);
  earLeft.rotation.set(0.22, 0.20, -0.18);
  const earLMesh = new THREE.Mesh(earGeo, coatMat);
  earLMesh.castShadow = true;
  earLeft.add(earLMesh);
  headPivot.add(earLeft);

  const earRight = new THREE.Group();
  earRight.position.set(-0.095 * hW, 0.14, 0.01);
  earRight.rotation.set(0.22, -0.20, 0.18);
  const earRMesh = new THREE.Mesh(earGeo, coatMat);
  earRMesh.castShadow = true;
  earRight.add(earRMesh);
  headPivot.add(earRight);

  // Spiraled pearlescent unicorn horn embedded into forehead with organic collar blend
  const hornBaseCollarGeo = track(new THREE.CylinderGeometry(0.044 * m.hornThickness, 0.062 * m.hornThickness, 0.07, 14));
  const hornCollar = new THREE.Mesh(hornBaseCollarGeo, fluffMat);
  hornCollar.position.set(0, 0.125, 0.175 * hL);
  hornCollar.rotation.x = 0.66;
  headPivot.add(hornCollar);

  const hornGeo = track(buildSpiralHornGeo(0.76 * m.hornLength, 0.042 * m.hornThickness, m.hornSpiralTurns));
  const hornMesh = new THREE.Mesh(hornGeo, hornMat);
  hornMesh.position.set(0, 0.118, 0.172 * hL);
  hornMesh.rotation.x = 0.66;
  hornMesh.castShadow = true;
  headPivot.add(hornMesh);

  // Delicate silky forelock parting smoothly around the horn collar
  for (const fx of [-0.042, 0.042]) {
    const foreGeo = track(buildHairLockGeo(0.28 * m.maneVolume, 0.042, 0.032, 0.05, fx * 0.5));
    const foreMesh = new THREE.Mesh(foreGeo, maneMat);
    foreMesh.position.set(fx, 0.16, 0.105 * hL);
    foreMesh.rotation.set(-0.42, 0, fx * 4.2);
    headPivot.add(foreMesh);
  }

  // --- D. 4 SEAMLESS ARTICULATED EQUINE LEGS (DOMED SOCKETS + EXACT y = 0 HOOVES!) ---
  const lT = m.legThickness;
  const fluffR = m.fetlockFluff;

  // Rounded muscular shoulder/haunch caps tucked UP inside torso so joints never poke out!
  const frontUpperGeo = track(buildTaperedLimbGeo([
    { t: -0.14, rx: 0.04 * lT, rz: 0.05 * lT, offZ: 0.02 },
    { t: -0.06, rx: 0.155 * lT, rz: 0.195 * lT, offZ: 0.02 },
    { t: 0.04, rx: 0.185 * lT, rz: 0.22 * lT, offZ: 0.02 },
    { t: 0.28, rx: 0.135 * lT, rz: 0.155 * lT, offZ: 0.01 },
    { t: 0.54, rx: 0.10 * lT, rz: 0.11 * lT, offZ: 0.0 },
    { t: 0.72, rx: 0.088 * lT, rz: 0.092 * lT, offZ: 0.0 },
    { t: 0.76, rx: 0.055 * lT, rz: 0.058 * lT, offZ: 0.0 },
  ], 14));
  const hindUpperGeo = track(buildTaperedLimbGeo([
    { t: -0.16, rx: 0.05 * lT, rz: 0.06 * lT, offZ: 0.02 },
    { t: -0.06, rx: 0.19 * lT, rz: 0.25 * lT, offZ: 0.02 },
    { t: 0.05, rx: 0.225 * lT, rz: 0.285 * lT, offZ: 0.01 },
    { t: 0.30, rx: 0.175 * lT, rz: 0.215 * lT, offZ: -0.05 },
    { t: 0.60, rx: 0.115 * lT, rz: 0.142 * lT, offZ: -0.14 },
    { t: 0.78, rx: 0.088 * lT, rz: 0.102 * lT, offZ: -0.18 },
    { t: 0.82, rx: 0.055 * lT, rz: 0.062 * lT, offZ: -0.18 },
  ], 14));
  const cannonGeo = track(buildTaperedLimbGeo([
    { t: -0.04, rx: 0.072 * lT, rz: 0.078 * lT },
    { t: 0.04, rx: 0.084 * lT, rz: 0.088 * lT },
    { t: 0.32, rx: 0.062 * lT, rz: 0.068 * lT },
    { t: 0.66, rx: 0.058 * lT, rz: 0.064 * lT },
    { t: 0.80, rx: 0.074 * lT, rz: 0.078 * lT },
    { t: 0.84, rx: 0.052 * lT, rz: 0.054 * lT },
  ], 12));
  const pasternGeo = track(buildTaperedLimbGeo([
    { t: -0.03, rx: 0.060 * lT, rz: 0.062 * lT },
    { t: 0.04, rx: 0.064 * lT, rz: 0.066 * lT },
    { t: 0.24, rx: 0.070 * lT, rz: 0.074 * lT, offZ: 0.04 },
  ], 12));
  const featherGeo = track(buildHairLockGeo(0.24 * fluffR, 0.052 * lT * fluffR, 0.042 * lT, -0.07, 0.0));
  const hoofGeo = track(buildEquineHoofGeo(0.078 * lT, 0.20));

  const legs: UnicornLegRig[] = [];
  const legDefs: Array<{ isFront: boolean; side: -1 | 1; x: number; y: number; z: number; upperLen: number }> = [
    { isFront: true, side: 1, x: 0.27 * cb, y: 1.96, z: 0.74 * bL, upperLen: 0.72 },
    { isFront: true, side: -1, x: -0.27 * cb, y: 1.96, z: 0.74 * bL, upperLen: 0.72 },
    { isFront: false, side: 1, x: 0.285 * g, y: 2.02, z: -0.90 * bL, upperLen: 0.78 },
    { isFront: false, side: -1, x: -0.285 * g, y: 2.02, z: -0.90 * bL, upperLen: 0.78 },
  ];

  for (const d of legDefs) {
    const upperPivot = new THREE.Group();
    upperPivot.position.set(d.x, d.y, d.z);
    bodyGroup.add(upperPivot);

    const upperMesh = new THREE.Mesh(d.isFront ? frontUpperGeo : hindUpperGeo, coatMat);
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    upperPivot.add(upperMesh);

    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, -d.upperLen, d.isFront ? 0 : -0.18);
    upperPivot.add(lowerPivot);

    const cannonMesh = new THREE.Mesh(cannonGeo, coatMat);
    cannonMesh.castShadow = true;
    cannonMesh.receiveShadow = true;
    lowerPivot.add(cannonMesh);

    const pasternPivot = new THREE.Group();
    pasternPivot.position.set(0, -0.80, 0);
    lowerPivot.add(pasternPivot);

    const pasternMesh = new THREE.Mesh(pasternGeo, coatMat);
    pasternMesh.castShadow = true;
    pasternPivot.add(pasternMesh);

    // Organic curved fetlock feathering locks tucked cleanly behind fetlock
    if (fluffR > 0.75) {
      const fLock = new THREE.Mesh(featherGeo, fluffMat);
      fLock.position.set(0, 0.02, -0.055 * lT);
      fLock.rotation.x = 0.25;
      pasternPivot.add(fLock);
    }

    const hoof = new THREE.Mesh(hoofGeo, hoofMat);
    hoof.position.set(0, -0.24, 0.04);
    hoof.castShadow = true;
    hoof.receiveShadow = true;
    pasternPivot.add(hoof);

    legs.push({ isFront: d.isFront, side: d.side, upperPivot, lowerPivot, pasternPivot });
  }

  // --- E. ARTICULATED FLOWING TAIL (EMBEDDED CLEANLY INTO CROUP!) ---
  const tailSegments: THREE.Group[] = [];
  const tVol = m.tailVolume;
  const tailBase = new THREE.Group();
  tailBase.position.set(0, 2.28, -1.16 * bL);
  bodyGroup.add(tailBase);

  const dockSegLengths = [0.34, 0.42, 0.46, 0.48];
  let parentTail: THREE.Group = tailBase;
  for (let s = 0; s < dockSegLengths.length; s++) {
    const seg = new THREE.Group();
    if (s > 0) seg.position.set(0, -dockSegLengths[s - 1] * 0.85, -0.06);
    parentTail.add(seg);

    const lockOffsets = s === 0 ? [0] : [-0.055, 0, 0.055];
    for (const ox of lockOffsets) {
      const w = (0.092 + s * 0.024) * tVol * (ox === 0 ? 1.0 : 0.70);
      const geo = track(buildHairLockGeo(dockSegLengths[s] * 1.25, w, w * 0.74, -0.09 - s * 0.04, ox * 0.4));
      const mesh = new THREE.Mesh(geo, tailMat);
      mesh.position.set(ox * tVol, 0, s === 0 ? -0.05 : 0);
      mesh.castShadow = true;
      seg.add(mesh);
    }
    tailSegments.push(seg);
    parentTail = seg;
  }
  tailSegments[0].rotation.x = 0.28;
  tailSegments[1].rotation.x = 0.14;
  tailSegments[2].rotation.x = 0.06;

  // Soft radial contact shadow grounded beneath hooves
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const sCtx = shCanvas.getContext('2d')!;
  const sg = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sg.addColorStop(0, 'rgba(18, 12, 10, 0.55)');
  sg.addColorStop(0.55, 'rgba(18, 12, 10, 0.24)');
  sg.addColorStop(1, 'rgba(18, 12, 10, 0)');
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 128, 128);
  const shTex = track(new THREE.CanvasTexture(shCanvas));
  const shMat = track(new THREE.MeshBasicMaterial({
    map: shTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  }));
  const shGeo = track(new THREE.PlaneGeometry(2.6, 4.4));
  shGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(shGeo, shMat);
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    saddleAnchor,
    torsoMesh,
    torsoBasePositions,
    neckPivot,
    headPivot,
    hornMesh,
    earLeft,
    earRight,
    eyelidLeft,
    eyelidRight,
    legs,
    tailSegments,
    maneLocks,
    contactShadow,
    dna,
    animState: {
      gaitPhase: dna.animation.phaseOffset,
      grazeBlend: 0,
      restBlend: 0,
      blinkTimer: 1.5 + (dna.seed % 4),
      blinkProgress: 0,
      earTimer: 2.0 + ((dna.seed >> 3) % 4),
      earTargetL: 0,
      earTargetR: 0,
      lastPregnancyStep: 0,
      lastHoofPhase: 0,
      headLookYaw: 0,
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

// =========================================================================
// 5. NATURAL PROCEDURAL EQUINE ANIMATIONS (UNIQUE PER UNICORN DNA!)
// =========================================================================
export interface UnicornAnimInput {
  delta: number;
  elapsed: number;
  speed: number;
  behavior: UnicornBehaviorState;
  growthProgress: number;
  pregnancyProgress: number;
  onHoofStep?: (intensity: number) => void;
}

export function updateUnicornAnimation(rig: UnicornRig, input: UnicornAnimInput): void {
  const { delta, elapsed, speed, behavior, growthProgress, pregnancyProgress } = input;
  const a = rig.dna.animation;
  const m = rig.dna.morphology;
  const s = rig.animState;

  const ageScale = 0.48 + 0.52 * Math.pow(Math.max(0, Math.min(1, growthProgress)), 0.88);
  const fullScale = m.heightScale * ageScale * 0.94;
  rig.bodyGroup.scale.set(fullScale, fullScale * (0.97 + 0.03 * growthProgress), fullScale);
  const hornScale = 0.22 + 0.78 * Math.pow(Math.max(0, Math.min(1, growthProgress)), 1.15);
  rig.hornMesh.scale.set(hornScale, hornScale, hornScale);
  rig.contactShadow.scale.set(fullScale, 1, fullScale);

  applyUnicornPregnancyBelly(rig, pregnancyProgress);

  s.blinkTimer -= delta;
  if (s.blinkTimer <= 0 && s.blinkProgress === 0) {
    s.blinkProgress = 0.001;
  }
  let blinkAmt = 0;
  if (s.blinkProgress > 0) {
    s.blinkProgress += delta / 0.16;
    if (s.blinkProgress >= 1) {
      s.blinkProgress = 0;
      s.blinkTimer = a.blinkIntervalSec * (0.75 + Math.random() * 0.5);
    } else {
      blinkAmt = Math.sin(s.blinkProgress * Math.PI);
    }
  }
  rig.eyelidLeft.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.55, 0.08, blinkAmt);
  rig.eyelidRight.rotation.x = rig.eyelidLeft.rotation.x;

  s.earTimer -= delta;
  if (s.earTimer <= 0) {
    s.earTimer = (1.8 + Math.random() * 2.8) / a.earAlertness;
    s.earTargetL = (Math.random() - 0.45) * 0.40;
    s.earTargetR = (Math.random() - 0.45) * 0.40;
  }
  rig.earLeft.rotation.y = THREE.MathUtils.damp(rig.earLeft.rotation.y, 0.20 + s.earTargetL, 7, delta);
  rig.earRight.rotation.y = THREE.MathUtils.damp(rig.earRight.rotation.y, -0.20 + s.earTargetR, 7, delta);

  const moving = speed > 0.35;
  const isTrotting = behavior === 'trot' || speed > 5.0;
  const targetGraze = !moving && behavior === 'graze' ? 1 : 0;
  const targetRest = !moving && behavior === 'rest' ? 1 : 0;
  s.grazeBlend = THREE.MathUtils.damp(s.grazeBlend, targetGraze, 2.2, delta);
  s.restBlend = THREE.MathUtils.damp(s.restBlend, targetRest, 1.8, delta);

  const cadence = isTrotting ? speed * 0.72 * a.strideTempo : speed * 0.92 * a.strideTempo;
  if (moving) {
    s.gaitPhase += delta * cadence * Math.PI;
    const stepCycle = Math.floor(s.gaitPhase / Math.PI);
    if (stepCycle !== s.lastHoofPhase) {
      s.lastHoofPhase = stepCycle;
      if (input.onHoofStep) input.onHoofStep(isTrotting ? 0.9 : 0.48);
    }
  } else {
    s.gaitPhase += delta * 0.4;
  }

  const breath = Math.sin(elapsed * (1.25 + pregnancyProgress * 0.35) + a.phaseOffset) * 0.018;
  const moveBob = moving
    ? Math.sin(s.gaitPhase * 2) * (isTrotting ? 0.075 : 0.032) * a.strideHeight
    : 0;
  rig.bodyGroup.position.y = moveBob - s.restBlend * 0.88 + breath * 0.25;

  const walkAmt = moving ? Math.min(1, speed / 2.2) : 0;
  const trotAmt = isTrotting ? Math.min(1, (speed - 4.0) / 3.0) : 0;
  const phaseOffsets = isTrotting
    ? [0, Math.PI, Math.PI, 0]
    : [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];

  rig.legs.forEach((leg, idx) => {
    const ph = s.gaitPhase + phaseOffsets[idx];
    const swing = Math.sin(ph);
    const lift = Math.max(0, Math.cos(ph));

    const amp = (0.28 + trotAmt * 0.20) * a.strideHeight * walkAmt;
    let upperX = -swing * amp;
    let lowerX = leg.isFront
      ? Math.max(0, lift * (0.42 + trotAmt * 0.30) * walkAmt)
      : -Math.max(0, lift * (0.34 + trotAmt * 0.24) * walkAmt);
    let pasternX = -swing * 0.12 * walkAmt;

    if (s.grazeBlend > 0.02 && leg.isFront) {
      upperX += leg.side * 0.05 * s.grazeBlend;
    }

    if (s.restBlend > 0.01) {
      if (leg.isFront) {
        upperX = THREE.MathUtils.lerp(upperX, -0.82, s.restBlend);
        lowerX = THREE.MathUtils.lerp(lowerX, 1.52, s.restBlend);
        pasternX = THREE.MathUtils.lerp(pasternX, 0.22, s.restBlend);
      } else {
        upperX = THREE.MathUtils.lerp(upperX, -1.04, s.restBlend);
        lowerX = THREE.MathUtils.lerp(lowerX, 1.48, s.restBlend);
        pasternX = THREE.MathUtils.lerp(pasternX, 0.24, s.restBlend);
      }
    }

    leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, upperX, 10, delta);
    leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, lowerX, 10, delta);
    leg.pasternPivot.rotation.x = THREE.MathUtils.damp(leg.pasternPivot.rotation.x, pasternX, 10, delta);
  });

  const nibble = s.grazeBlend * Math.sin(elapsed * 3.1 + a.phaseOffset) * 0.045;
  const idleLook = !moving && behavior !== 'graze'
    ? Math.sin(elapsed * 0.42 + a.phaseOffset) * 0.18
    : 0;
  const walkHeadNod = moving
    ? Math.sin(s.gaitPhase * 2 - 0.5) * (isTrotting ? 0.055 : 0.075) * a.headBobAmp
    : 0;

  const targetNeckX =
    a.neckCarriage +
    walkHeadNod +
    s.grazeBlend * (1.24 + nibble) +
    s.restBlend * 0.16 +
    (behavior === 'court' ? -0.12 : 0) +
    breath * 0.4;
  const targetHeadX =
    -0.06 - walkHeadNod * 0.65 - s.grazeBlend * (0.28 + nibble * 1.4) + (behavior === 'court' ? 0.12 : 0);

  rig.neckPivot.rotation.x = THREE.MathUtils.damp(rig.neckPivot.rotation.x, targetNeckX, 5.5, delta);
  rig.neckPivot.rotation.y = THREE.MathUtils.damp(rig.neckPivot.rotation.y, idleLook * 0.55, 4.0, delta);
  rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, targetHeadX, 6.0, delta);
  rig.headPivot.rotation.y = THREE.MathUtils.damp(rig.headPivot.rotation.y, idleLook * 0.45, 4.5, delta);

  for (let i = 0; i < rig.maneLocks.length; i++) {
    const lk = rig.maneLocks[i];
    const wave = Math.sin(elapsed * (2.1 + walkAmt * 2.4) + i * 0.65 + a.phaseOffset) * (0.04 + walkAmt * 0.08);
    lk.rotation.z = wave + (i % 5 === 0 ? -0.10 : 0.10);
    lk.rotation.x = walkAmt * 0.18 + s.grazeBlend * 0.12;
  }

  const tailSpeed = a.tailSwishSpeed + walkAmt * 1.4;
  const tailAmp = a.tailSwishAmp * (0.75 + walkAmt * 0.45);
  const swish = Math.sin(elapsed * tailSpeed + a.phaseOffset) * tailAmp;
  const lift = walkAmt * (isTrotting ? 0.44 : 0.18) + (behavior === 'court' ? 0.24 : 0);
  rig.tailSegments[0].rotation.set(0.28 + lift, swish, swish * 0.35);
  rig.tailSegments[1].rotation.set(0.14 + lift * 0.3, swish * 0.75, 0);
  rig.tailSegments[2].rotation.set(0.06, swish * 0.6, 0);
  rig.tailSegments[3].rotation.set(0.04, swish * 0.5, 0);
}
