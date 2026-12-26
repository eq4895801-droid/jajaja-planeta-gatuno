import * as THREE from 'three';
import type { CatDNA, CatMorphology, EmoteType, HeldItemState } from '../shared/types';
import { computeCatGrowthScale } from '../shared/planetMath';
import { getOptionalCatMorphology } from '../shared/catMorphology';
import {
  createCatFaceTextureSet,
  createCatFurTextureSet,
  createCatIrisTexture,
  createCatNoseBumpTexture,
  createCatTailTextureSet,
} from './textures';

export interface CatLegRig {
  upperPivot: THREE.Group;
  lowerPivot: THREE.Group;
  restLocalPos: THREE.Vector3;
  isFront: boolean;
  isLeft: boolean;
  upperRestX: number;
  lowerRestX: number;
}

export interface CatColliderMetrics {
  bodyRadius: number;
  bodyHalfLength: number;
  headRadius: number;
  hipHeight: number;
  pawBasePositions: Array<{ x: number; z: number }>; // Local cat-space paw footprints
  boundingHeight: number;
}

export interface CatRig {
  dna: CatDNA;
  root: THREE.Group;           // Positioned flush on terrain surface, aligned to local planet up + yaw
  tiltPivot: THREE.Group;      // Tilts smoothly to match terrain slope under paws
  bodyGroup: THREE.Group;      // Breathing, bounce, crouch, ragdoll, emote transforms
  torsoMesh: THREE.Mesh;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group;
  mouthOpenGroup: THREE.Group;
  mouthAnchor: THREE.Group;
  earLeftPivot: THREE.Group;
  earRightPivot: THREE.Group;
  eyelidLeft: THREE.Mesh;
  eyelidRight: THREE.Mesh;
  legs: CatLegRig[];
  tailSegments: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  contactShadow: THREE.Mesh;
  nameSprite: THREE.Sprite;
  chatSprite: THREE.Sprite;
  chatHideTimeout: number | null;
  collider: CatColliderMetrics;
  // Runtime animation state unique to this cat
  animState: {
    gaitPhase: number;
    prevSinFront: number;
    prevSinBack: number;
    blinkTimer: number;
    blinkProgress: number; // 0 = open, >0 blinking
    isDoubleBlink: boolean;
    earTwitchTimer: number;
    earTwitchTarget: number; // -1 left, 1 right, 0 both
    earTwitchEnergy: number;
    landSquash: number;
    airStretch: number;
    meowMouthTimer: number;
    meowDuration: number;
    scratchTimer: number;
    scratchDuration: number;
    scratchVariant: number; // 0 left swipe, 1 right swipe, 2 double swipe, 3 lunge pounce
    angryTimer: number;
    currentPitchSlope: number;
    currentRollSlope: number;
    torsoBaseY: number;
    growthScale: number;
    baseTagY: number;
    baseShadowW: number;
    baseShadowL: number;
    tailRestLift: number;
    tailBaseCurlX: number;
  };
  texturesToDispose: THREE.Texture[];
}

function buildNametagTexture(nameText: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 76;
  const ctx = canvas.getContext('2d')!;
  const label = (nameText || 'Gatito').trim().slice(0, 18) || 'Gatito';

  ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif';
  const textW = ctx.measureText(label).width;
  const pillW = Math.min(352, Math.max(132, textW + 56));
  const pillX = (384 - pillW) * 0.5;

  // Soft warm translucent dark badge with subtle coat-accent outline
  ctx.fillStyle = 'rgba(18, 22, 32, 0.80)';
  ctx.beginPath();
  ctx.roundRect(pillX, 11, pillW, 54, 27);
  ctx.fill();

  ctx.lineWidth = 3;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#fffdf9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 192, 39);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createNametagSprite(nameText: string, accentHex: string): THREE.Sprite {
  const tex = buildNametagTexture(nameText, accentHex);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.55, 0.50, 1);
  return sprite;
}

export function updateCatNametag(rig: CatRig, nameText: string, accentHex?: string): void {
  const oldMap = rig.nameSprite.material.map;
  if (oldMap) oldMap.dispose();
  const nextTex = buildNametagTexture(nameText, accentHex ?? rig.dna.colors.primary);
  rig.nameSprite.material.map = nextTex;
  rig.nameSprite.material.needsUpdate = true;
  rig.nameSprite.visible = true;
}

function createChatBubbleSprite(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(255, 252, 249, 0.96)';
  ctx.beginPath();
  ctx.roundRect(12, 10, 336, 62, 18);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(217, 119, 146, 0.7)';
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 252, 249, 0.96)';
  ctx.beginPath();
  ctx.moveTo(168, 71);
  ctx.lineTo(192, 71);
  ctx.lineTo(180, 86);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const display = text.length > 26 ? text.slice(0, 24) + '…' : text;
  ctx.fillText(display, 180, 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.85, 1);
  sprite.visible = false;
  return sprite;
}

export function updateCatChatBubble(rig: CatRig, text: string, durationMs = 4500): void {
  const oldMap = rig.chatSprite.material.map;
  if (oldMap) oldMap.dispose();
  const nextSprite = createChatBubbleSprite(text);
  rig.chatSprite.material.map = nextSprite.material.map;
  rig.chatSprite.material.needsUpdate = true;
  nextSprite.material.dispose();
  rig.chatSprite.visible = true;

  if (rig.chatHideTimeout !== null) {
    window.clearTimeout(rig.chatHideTimeout);
  }
  rig.chatHideTimeout = window.setTimeout(() => {
    rig.chatSprite.visible = false;
    rig.chatHideTimeout = null;
  }, durationMs);
}

/**
 * Smooth lofted athletic feline torso with clear chest depth, unmistakable
 * slender waist tuck, and rounded muscular hindquarters.
 * UV maps u=0/1 to ventral belly, u=0.5 to dorsal spine stripe, v along Z.
 */
function createLoftedTorsoGeometry(
  baseR: number,
  totalLen: number,
  morph: CatMorphology | null,
): THREE.BufferGeometry {
  const lengthSegs = 28;
  const radialSegs = 28;

  const smoothstep = (e0: number, e1: number, x: number) => {
    const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return k * k * (3 - 2 * k);
  };

  // Evaluate anatomical feline cross-section along normalized t in [0 (rump) .. 1 (chest)]
  const sampleProfile = (t: number) => {
    // End cap rounding
    const rumpCap = Math.pow(smoothstep(0, 0.14, t), 0.56);
    const chestCap = Math.pow(smoothstep(1, 0.87, t), 0.58);
    const cap = rumpCap * chestCap;

    if (!morph) {
      // Exact original silhouette for all previously existing cats
      const pelvisArch = Math.exp(-Math.pow((t - 0.22) / 0.18, 2)) * 0.20;
      const shoulderCrest = Math.exp(-Math.pow((t - 0.78) / 0.16, 2)) * 0.22;
      const backDip = Math.exp(-Math.pow((t - 0.50) / 0.18, 2)) * -0.06;
      const topY = baseR * (0.78 + pelvisArch + shoulderCrest + backDip) * cap;

      const chestDepth = Math.exp(-Math.pow((t - 0.74) / 0.20, 2)) * 0.36;
      const waistTuck = Math.exp(-Math.pow((t - 0.44) / 0.18, 2)) * -0.34;
      const rumpLow = Math.exp(-Math.pow((t - 0.18) / 0.16, 2)) * 0.08;
      const bottomY = -baseR * Math.max(0.18, 0.62 + chestDepth + waistTuck + rumpLow) * cap;

      const hipWidth = Math.exp(-Math.pow((t - 0.21) / 0.19, 2)) * 0.20;
      const shoulderWidth = Math.exp(-Math.pow((t - 0.76) / 0.18, 2)) * 0.16;
      const waistNarrow = Math.exp(-Math.pow((t - 0.47) / 0.16, 2)) * -0.22;
      const width = baseR * Math.max(0.20, 0.78 + hipWidth + shoulderWidth + waistNarrow) * cap;

      const z = (t - 0.5) * totalLen;
      return { z, topY, bottomY, width };
    }

    // Dorsal spine line uniquely shaped per future cat (always graceful athletic arch)
    const pelvisArch = Math.exp(-Math.pow((t - 0.22) / 0.18, 2)) * (0.17 + Math.max(0, morph.torsoArch));
    const shoulderCrest = Math.exp(-Math.pow((t - 0.78) / 0.16, 2)) * (0.19 + morph.shoulderWidth * 0.25);
    const backDip = Math.exp(-Math.pow((t - 0.50) / 0.18, 2)) * (-0.08 + morph.torsoArch * 0.6);
    const topY = baseR * (0.76 + pelvisArch + shoulderCrest + backDip) * cap;

    // Ventral belly line (deep ribcage/chest forward, clear slender waist tuck, rounded rump)
    const chestDepth = Math.exp(-Math.pow((t - 0.74) / 0.20, 2)) * morph.chestDepth;
    const waistTuck = Math.exp(-Math.pow((t - 0.44) / 0.18, 2)) * -morph.waistTuck;
    const rumpLow = Math.exp(-Math.pow((t - 0.18) / 0.16, 2)) * 0.08;
    const bottomY = -baseR * Math.max(0.18, 0.60 + chestDepth + waistTuck + rumpLow) * cap;

    // Lateral half-width (hourglass feline view uniquely tuned per future cat)
    const hipWidth = Math.exp(-Math.pow((t - 0.21) / 0.19, 2)) * morph.hipWidth;
    const shoulderWidth = Math.exp(-Math.pow((t - 0.76) / 0.18, 2)) * morph.shoulderWidth;
    const waistNarrow = Math.exp(-Math.pow((t - 0.47) / 0.16, 2)) * -(0.16 + morph.waistTuck * 0.34);
    const width = baseR * Math.max(0.20, 0.76 + hipWidth + shoulderWidth + waistNarrow) * cap;

    const z = (t - 0.5) * totalLen;
    return { z, topY, bottomY, width };
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const { z, topY, bottomY, width } = sampleProfile(t);
    const midY = (topY + bottomY) * 0.5;
    const halfH = Math.max(0.004, (topY - bottomY) * 0.5);
    const w = Math.max(0.004, width);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2; // 0=belly(-Y), PI/2=+X, PI=spine(+Y), 3PI/2=-X
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Subtle squared-off athletic ribcage/hip contour (more mammalian than a plain ellipse)
      const flare = 1 + 0.05 * Math.cos(theta * 2) * (1 - Math.abs(t - 0.5) * 1.4);
      const x = sinT * w * flare;
      const y = midY - cosT * halfH;

      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + (j + 1);
      const d = (i + 1) * stride + (j + 1);
      indices.push(a, c, b);
      indices.push(c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slender, muscular, clearly visible feline neck lofted cleanly upward along +Y.
 * Base blends into chest/shoulders; top tapers gracefully to carry the head.
 */
function createLoftedNeckGeometry(baseR: number, topR: number, len: number): THREE.BufferGeometry {
  const heightSegs = 12;
  const radialSegs = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= heightSegs; i++) {
    const t = i / heightSegs;
    const y = t * len;
    // Slight concave graceful curve along the back of the neck
    const taper = THREE.MathUtils.lerp(baseR, topR, Math.pow(t, 0.85));
    const widthX = taper * THREE.MathUtils.lerp(0.92, 0.88, t);
    const depthZ = taper * THREE.MathUtils.lerp(1.12, 0.96, t);
    const zShift = Math.sin(t * Math.PI * 0.65) * baseR * 0.14;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      // u=0 front throat (-Y->+Z), u=0.5 back nape (-Z)
      const x = Math.sin(theta) * widthX;
      const z = Math.cos(theta) * depthZ + zShift;
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + (j + 1);
      const d = (i + 1) * stride + (j + 1);
      // Outward winding around +Y with x=sin(theta), z=cos(theta)
      indices.push(a, c, b);
      indices.push(c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Refined sculpted feline wedge cranium with broad flat brow, tapered cheekbones,
 * slight occipital roundness, and clean front-facing UV projection so forehead "M"
 * and wildcat cheek stripes align crisply between ears and eye corners.
 */
function createFelineCraniumGeometry(radius: number, morph: CatMorphology | null): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 28, 22);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / radius;
    const ny = v.y / radius;
    const nz = v.z / radius;

    // Slight flat crown between the ears
    let yScale = 0.87;
    if (ny > 0.45) yScale -= (ny - 0.45) * 0.16;

    // Exact original wedge face for existing cats; sculpted variation for future cats
    let xScale = 0.98 * (morph ? morph.craniumWidth : 1.0);
    if (nz > 0.05) {
      if (ny < 0.0) xScale -= Math.min(0.28, -ny * 0.24) * nz;
      if (ny > 0.25) xScale += 0.06 * nz * (1 - ny);
      if (nz > 0.55) xScale -= (nz - 0.55) * 0.34;
    }

    const cheekBump =
      Math.exp(-Math.pow((Math.abs(nx) - 0.72) / 0.28, 2)) *
      Math.exp(-Math.pow((ny + 0.14) / 0.24, 2)) *
      Math.max(0, nz + 0.15) *
      (morph ? morph.cheekFullness : 0.11);

    const browBump =
      Math.exp(-Math.pow((Math.abs(nx) - 0.36) / 0.24, 2)) *
      Math.exp(-Math.pow((ny - 0.32) / 0.18, 2)) *
      Math.max(0, nz) *
      0.065;

    const zScale = morph
      ? (nz > 0 ? 1.0 + (morph.snoutLength - 0.95) * 0.32 : 0.98)
      : (nz > 0 ? 1.04 : 0.98);

    const fx = v.x * xScale + Math.sign(v.x) * cheekBump * radius;
    const fy = v.y * yScale;
    const fz = v.z * zScale + browBump * radius;
    pos.setXYZ(i, fx, fy, fz);

    // Front-aligned UV mapping (u=0.5 centered on nose/forehead, v=1 at crown, v=0 at chin)
    const u = 0.5 + Math.asin(Math.max(-1, Math.min(1, nx))) / Math.PI * (nz >= 0 ? 0.92 : 0.75);
    const vCoord = 0.5 + Math.asin(Math.max(-1, Math.min(1, ny))) / Math.PI;
    uv.setXY(i, u, vCoord);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Custom sculpted curved concave wildcat ear cup (outer rounded shell with recessed bowl).
 */
function createConcaveEarGeometry(
  width: number,
  height: number,
  depth: number,
  isInner: boolean,
  tipRoundness: number | null = null,
): THREE.BufferGeometry {
  const segH = 10;
  const segW = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segH; i++) {
    const t = i / segH; // 0 = base, 1 = slightly rounded apex
    const y = t * height;
    // Exact original curve when tipRoundness is null; unique graceful silhouette for future cats
    const profileW =
      tipRoundness === null
        ? width * Math.pow(1 - t * 0.92, 0.78) * (1 + Math.sin(t * Math.PI) * 0.16)
        : width *
          Math.pow(1 - t * (0.94 - tipRoundness * 0.08), 0.56 + tipRoundness * 0.42) *
          (1 + Math.sin(t * Math.PI) * 0.16);
    const innerScale = isInner ? 0.74 : 1.0;

    for (let j = 0; j <= segW; j++) {
      const s = j / segW; // 0 = left rim, 1 = right rim
      const sx = (s - 0.5) * 2; // -1 .. +1
      const x = sx * profileW * innerScale * 0.5;

      // Concave spoon curve (deepest along center vertical axis, rims curve forward)
      const bowl = (1 - sx * sx) * (1 - t * 0.72);
      const zCurve = isInner
        ? -bowl * depth * 0.42 + depth * 0.24 * (1 - t * 0.55)
        : -bowl * depth * 0.78 + depth * 0.12 * (1 - t * 0.5);

      positions.push(x, y * (isInner ? 0.84 : 1.0) + (isInner ? height * 0.05 : 0), zCurve);
      uvs.push(s, t);
    }
  }

  const stride = segW + 1;
  for (let i = 0; i < segH; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved tapered whisker built along a smooth quadratic Bezier arc.
 */
function createCurvedWhisker(
  origin: THREE.Vector3,
  mid: THREE.Vector3,
  tip: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
): THREE.Mesh {
  const curve = new THREE.QuadraticBezierCurve3(origin, mid, tip);
  const geo = new THREE.TubeGeometry(curve, 6, radius, 4, false);
  // Subtle taper toward tip
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const cPt = new THREE.Vector3();
  const radialStride = 5;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    curve.getPoint(t, cPt);
    const shrink = 1 - t * 0.72;
    for (let j = 0; j < radialStride; j++) {
      const idx = i * radialStride + j;
      if (idx >= pos.count) break;
      v.fromBufferAttribute(pos, idx);
      v.sub(cPt).multiplyScalar(shrink).add(cPt);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a sleek, athletic, anatomically sculpted realistic wildcat/tabby rig
 * matching the reference silhouette while keeping every player's permanent CatDNA unique.
 */
export function buildUniqueCatRig(
  dna: CatDNA,
  contactShadowTex: THREE.CanvasTexture,
  maxAnisotropy: number,
  isLocalPlayer: boolean,
): CatRig {
  const p = dna.proportions;
  const c = dna.colors;
  const morph = getOptionalCatMorphology(dna);

  // Existing cats (morph === null) keep their EXACT original proportions untouched.
  // Future cats (morph !== null) get harmonious uniqueness with always-graceful neck & waist.
  const buildEff = morph
    ? Math.min(0.99, Math.max(0.80, p.build))
    : Math.min(1.0, Math.max(0.76, p.build * 0.90));
  const torsoLenEff = morph
    ? Math.min(1.22, Math.max(0.98, p.torsoLength))
    : Math.max(1.04, p.torsoLength * 1.04);
  const legLenEff = morph
    ? Math.min(1.22, Math.max(0.96, p.legLength))
    : Math.max(0.98, p.legLength);
  const neckLenEff = morph
    ? Math.min(1.56, Math.max(1.22, p.neckLength))
    : Math.max(1.22, p.neckLength);
  const tailLenEff = morph
    ? Math.min(1.48, Math.max(1.06, p.tailLength))
    : Math.max(1.18, p.tailLength);
  const tailThickEff = morph
    ? Math.min(1.16, Math.max(0.74, p.tailThickness))
    : Math.min(0.94, Math.max(0.72, p.tailThickness));
  const earScaleEff = morph
    ? Math.min(1.28, Math.max(1.00, p.earScale))
    : Math.max(1.06, p.earScale);
  const headScaleEff = morph
    ? Math.min(1.09, Math.max(0.90, p.headScale))
    : Math.min(1.08, Math.max(0.90, p.headScale * 0.96));

  const furSet = createCatFurTextureSet(dna, maxAnisotropy);
  const faceSet = createCatFaceTextureSet(dna, maxAnisotropy);
  const irisTexture = createCatIrisTexture(c.eyes, dna.patternSeed, Boolean(morph));
  const tailSet = createCatTailTextureSet(dna, maxAnisotropy);
  const noseBumpTex = createCatNoseBumpTexture(maxAnisotropy);
  const texturesToDispose: THREE.Texture[] = [
    furSet.map,
    furSet.bumpMap,
    furSet.normalMap,
    furSet.roughnessMap,
    faceSet.map,
    faceSet.bumpMap,
    faceSet.normalMap,
    irisTexture,
    tailSet.map,
    tailSet.bumpMap,
    tailSet.normalMap,
    noseBumpTex,
  ];

  const primarySheen = new THREE.Color(c.secondary).lerp(new THREE.Color(c.primary), 0.35).lerp(new THREE.Color('#fff4e4'), 0.30);
  const furMat = new THREE.MeshPhysicalMaterial({
    map: furSet.map,
    normalMap: furSet.normalMap,
    normalScale: new THREE.Vector2(1.18, 1.18),
    roughnessMap: furSet.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    sheen: 0.56,
    sheenRoughness: 0.56,
    sheenColor: primarySheen,
    envMapIntensity: 0.72,
  });
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceSet.map,
    normalMap: faceSet.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.48,
    sheenRoughness: 0.60,
    sheenColor: primarySheen,
    envMapIntensity: 0.68,
  });
  const tailMat = new THREE.MeshPhysicalMaterial({
    map: tailSet.map,
    normalMap: tailSet.normalMap,
    normalScale: new THREE.Vector2(1.08, 1.08),
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.52,
    sheenRoughness: 0.58,
    sheenColor: primarySheen,
    envMapIntensity: 0.70,
  });
  const bellyMat = new THREE.MeshPhysicalMaterial({
    color: c.secondary,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.48,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#fff8ee'),
    envMapIntensity: 0.66,
  });
  const markingMat = new THREE.MeshPhysicalMaterial({
    color: c.marking,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.40,
    sheenRoughness: 0.64,
    sheenColor: primarySheen,
    envMapIntensity: 0.64,
  });
  // Slightly darker charcoal-brown outer ear shell/tip
  const earOuterColor = new THREE.Color(c.primary).lerp(new THREE.Color(c.marking), 0.38);
  const earOuterMat = new THREE.MeshPhysicalMaterial({
    color: earOuterColor,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.64,
    sheenColor: primarySheen,
    envMapIntensity: 0.65,
    side: THREE.DoubleSide,
  });
  const innerEarMat = new THREE.MeshPhysicalMaterial({
    color: c.innerEar,
    roughness: 0.74,
    metalness: 0.0,
    sheen: 0.25,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color('#ffd6dc'),
    side: THREE.DoubleSide,
  });
  const earTuftColor = new THREE.Color(c.secondary).lerp(new THREE.Color('#f7efe2'), 0.45);
  const innerTuftMat = new THREE.MeshStandardMaterial({
    color: earTuftColor,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const darkRimMat = new THREE.MeshStandardMaterial({
    color: 0x161412,
    roughness: 0.36,
    metalness: 0.06,
  });
  const noseMat = new THREE.MeshPhysicalMaterial({
    color: c.nose,
    bumpMap: noseBumpTex,
    bumpScale: 0.012,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.58,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.95,
  });
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f0e8,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });
  const eyeEmissive = morph ? new THREE.Color(c.eyes).multiplyScalar(0.32) : new THREE.Color('#6b4505');
  const irisMat = new THREE.MeshStandardMaterial({
    map: irisTexture,
    emissive: eyeEmissive,
    emissiveMap: irisTexture,
    emissiveIntensity: morph ? 0.26 : 0.22,
    roughness: 0.10,
    metalness: 0.05,
    envMapIntensity: 1.1,
  });
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    envMapIntensity: 1.85,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x040405 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pawPadMat = new THREE.MeshPhysicalMaterial({
    color: c.pawPads,
    bumpMap: noseBumpTex,
    bumpScale: 0.008,
    roughness: 0.62,
    sheen: 0.18,
    sheenRoughness: 0.72,
  });
  const whiskerMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.28, metalness: 0.04 });
  const eyelidMat = new THREE.MeshPhysicalMaterial({
    color: earOuterColor,
    roughness: 0.82,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.66,
    sheenColor: primarySheen,
  });
  const throatColor = new THREE.Color(c.secondary).lerp(new THREE.Color(c.primary), 0.25);
  const throatMat = new THREE.MeshPhysicalMaterial({
    color: throatColor,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.48,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#fff5e8'),
    envMapIntensity: 0.66,
  });

  const root = new THREE.Group();
  const tiltPivot = new THREE.Group();
  // Female keeps the EXACT current sculpted cat silhouette; male is the same cat, slightly larger with natural tomcat traits
  const isMale = dna.gender === 'male';
  const sexScale = isMale ? 1.09 : 1.0;
  const effScale = p.scale * sexScale;
  const torsoBroad = isMale ? 1.06 : 1.0;
  const chestBroad = isMale ? 1.18 : 1.0;
  const shoulderBroad = isMale ? 1.12 : 1.0;
  const neckBroad = isMale ? 1.12 : 1.0;
  const jowlWide = isMale ? 1.38 : 1.0;
  const muzzleBroad = isMale ? 1.08 : 1.0;
  const pawBroad = isMale ? 1.08 : 1.0;

  const bodyGroup = new THREE.Group();
  bodyGroup.scale.setScalar(effScale);
  bodyGroup.userData.effScale = effScale;
  tiltPivot.add(bodyGroup);
  root.add(tiltPivot);

  // Dimension constants derived from athletic feline proportions
  const torsoRadius = 0.34 * buildEff;
  const torsoBodyLen = 1.44 * torsoLenEff;
  const upperLegLen = 0.49 * legLenEff;
  const lowerLegLen = 0.46 * legLenEff;
  const pawRadius = 0.088 * buildEff * pawBroad;
  const hipHeight = upperLegLen * 0.88 + lowerLegLen * 0.82 + pawRadius * 0.58;
  const legAttachY = -torsoRadius * 0.16;
  const torsoBaseY = hipHeight - legAttachY;

  // --- 1. Sculpted Lofted Athletic Torso (unique waist tuck & contour per cat!) ---
  const torsoGeo = createLoftedTorsoGeometry(torsoRadius, torsoBodyLen, morph);
  if (isMale) torsoGeo.scale(torsoBroad, 1.02, 1.0);
  const torsoMesh = new THREE.Mesh(torsoGeo, furMat);
  torsoMesh.position.set(0, torsoBaseY, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);

  // Soft chest ruff tucked seamlessly into front breastbone
  const chestRuffGeo = new THREE.SphereGeometry(torsoRadius * 0.62, 14, 12);
  chestRuffGeo.scale(0.84 * chestBroad, 1.08 * (isMale ? 1.05 : 1.0), 0.78 * (isMale ? 1.08 : 1.0));
  const chestRuff = new THREE.Mesh(chestRuffGeo, dna.pattern === 'solid' ? furMat : throatMat);
  chestRuff.position.set(0, -torsoRadius * 0.18, torsoBodyLen * 0.40);
  chestRuff.rotation.x = -0.26;
  torsoMesh.add(chestRuff);

  // Subtle sleek scapula / shoulder blade definition on both sides
  const scapulaGeo = new THREE.SphereGeometry(torsoRadius * 0.42, 12, 10);
  scapulaGeo.scale(0.54 * shoulderBroad, 1.12, 0.92 * shoulderBroad);
  for (const side of [-1, 1]) {
    const sc = new THREE.Mesh(scapulaGeo, furMat);
    sc.position.set(side * torsoRadius * 0.62 * torsoBroad, torsoRadius * 0.20, torsoBodyLen * 0.28);
    sc.rotation.z = side * -0.14;
    sc.rotation.x = 0.28;
    sc.castShadow = true;
    torsoMesh.add(sc);
  }

  // --- 2. Clearly Visible Longer Slender Neck ---
  const neckPivot = new THREE.Group();
  const neckLen = 0.44 * neckLenEff;
  const neckBaseR = torsoRadius * 0.56 * neckBroad;
  const neckTopR = torsoRadius * 0.40 * neckBroad;
  neckPivot.position.set(0, torsoRadius * 0.42, torsoBodyLen * 0.37);
  neckPivot.rotation.x = 0.44; // Graceful forward-upward wildcat neck stance
  neckPivot.userData.restX = 0.44;

  const neckGeo = createLoftedNeckGeometry(neckBaseR, neckTopR, neckLen);
  const neckMesh = new THREE.Mesh(neckGeo, furMat);
  neckMesh.position.set(0, -neckLen * 0.10, 0);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckPivot.add(neckMesh);

  // Subtle pale throat patch running smoothly down the front of the neck
  const throatGeo = new THREE.CapsuleGeometry(neckTopR * 0.54, neckLen * 0.46, 6, 10);
  throatGeo.scale(0.92 * chestBroad, 1.0, 0.52);
  const throatPatch = new THREE.Mesh(throatGeo, dna.pattern === 'solid' ? furMat : throatMat);
  throatPatch.position.set(0, neckLen * 0.32, neckBaseR * 0.62);
  throatPatch.rotation.x = -0.14;
  neckPivot.add(throatPatch);

  torsoMesh.add(neckPivot);

  // --- 3. Realistic Sculpted Feline Head ---
  const headPivot = new THREE.Group();
  const headRadius = 0.365 * headScaleEff;
  // Counter-rotate slightly so head faces forward level while neck rises forward!
  headPivot.position.set(0, neckLen * 0.86 + headRadius * 0.18, neckTopR * 0.12);
  headPivot.rotation.x = -0.36;
  headPivot.userData.restX = -0.36;
  neckPivot.add(headPivot);

  const craniumGeo = createFelineCraniumGeometry(headRadius, morph);
  if (isMale) craniumGeo.scale(1.06, 1.02, 1.03); // Subtle stronger tomcat jaw/brow
  const craniumMesh = new THREE.Mesh(craniumGeo, faceMat);
  craniumMesh.castShadow = true;
  craniumMesh.receiveShadow = true;
  headPivot.add(craniumMesh);

  // Soft angled cheek ruffs framing the jawline (fuller classic tomcat jowls on males!)
  const ruffGeo = new THREE.ConeGeometry(headRadius * 0.24, headRadius * 0.42, 8);
  ruffGeo.scale(0.68 * jowlWide, 1.0 * (isMale ? 1.22 : 1.0), 0.82 * (isMale ? 1.12 : 1.0));
  for (const side of [-1, 1]) {
    const ruff = new THREE.Mesh(ruffGeo, dna.pattern === 'siamese' ? markingMat : throatMat);
    ruff.position.set(side * headRadius * (isMale ? 0.78 : 0.72), -headRadius * 0.26, headRadius * 0.08);
    ruff.rotation.z = side * (isMale ? 1.24 : 1.18);
    ruff.rotation.y = side * -0.45;
    headPivot.add(ruff);
  }

  // Smooth tapered feline nasal bridge
  const bridgeGeo = new THREE.BoxGeometry(headRadius * 0.28, headRadius * 0.24, headRadius * 0.56);
  const bridgePos = bridgeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bridgePos.count; i++) {
    const bx = bridgePos.getX(i);
    const by = bridgePos.getY(i);
    const bz = bridgePos.getZ(i);
    const tFront = (bz / (headRadius * 0.56)) + 0.5; // 0=back, 1=front
    const narrow = THREE.MathUtils.lerp(1.18, 0.78, tFront);
    const droop = tFront * -headRadius * 0.055;
    bridgePos.setXYZ(i, bx * narrow, by * THREE.MathUtils.lerp(1.0, 0.76, tFront) + droop, bz);
  }
  bridgeGeo.computeVertexNormals();
  const bridgeMesh = new THREE.Mesh(bridgeGeo, faceMat);
  bridgeMesh.position.set(0, -headRadius * 0.04, headRadius * 0.80);
  bridgeMesh.rotation.x = 0.22;
  headPivot.add(bridgeMesh);

  // Sculpted dark-rimmed triangular feline nose leather (rhinarium)
  const noseGeo = new THREE.ConeGeometry(headRadius * 0.115, headRadius * 0.09, 6);
  noseGeo.rotateX(Math.PI * 0.5);
  noseGeo.rotateZ(Math.PI);
  noseGeo.scale(1.18, 0.84, 0.90);
  const noseMesh = new THREE.Mesh(noseGeo, noseMat);
  noseMesh.position.set(0, -headRadius * 0.11, headRadius * 1.12);
  headPivot.add(noseMesh);

  // Subtle dark rim / nostril contour framing the nose
  const noseRimGeo = new THREE.SphereGeometry(headRadius * 0.105, 10, 8);
  noseRimGeo.scale(1.22, 0.78, 0.58);
  const noseRim = new THREE.Mesh(noseRimGeo, darkRimMat);
  noseRim.position.set(0, -headRadius * 0.115, headRadius * 1.08);
  headPivot.add(noseRim);

  // Tiny dark nostrils
  const nostrilGeo = new THREE.SphereGeometry(headRadius * 0.022, 6, 5);
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(nostrilGeo, darkRimMat);
    nostril.position.set(side * headRadius * 0.052, -headRadius * 0.128, headRadius * 1.148);
    headPivot.add(nostril);
  }

  // Twin plump feline whisker pads (muzzle cushions)
  const padMuzzleMat = dna.pattern === 'siamese' ? markingMat : throatMat;
  const muzzlePadGeo = new THREE.SphereGeometry(headRadius * 0.19, 14, 12);
  muzzlePadGeo.scale(1.06 * p.muzzleWidth * muzzleBroad, 0.84, 0.92 * muzzleBroad);
  for (const side of [-1, 1]) {
    const mPad = new THREE.Mesh(muzzlePadGeo, padMuzzleMat);
    mPad.position.set(side * headRadius * 0.145, -headRadius * 0.24, headRadius * 0.94);
    mPad.castShadow = true;
    headPivot.add(mPad);
  }

  // Tiny dark vertical philtrum & mouth smile cleft between pads
  const cleftGeo = new THREE.CylinderGeometry(0.006, 0.006, headRadius * 0.11, 5);
  const cleft = new THREE.Mesh(cleftGeo, darkRimMat);
  cleft.position.set(0, -headRadius * 0.22, headRadius * 1.09);
  headPivot.add(cleft);

  // Articulated lower jaw pivot + cute inner mouth & pink tongue for expressive meows
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -headRadius * 0.27, headRadius * 0.72);
  headPivot.add(jawPivot);

  // Neat sculpted lower chin attached to the articulated jaw
  const chinGeo = new THREE.SphereGeometry(headRadius * 0.16, 12, 10);
  chinGeo.scale(1.18, 0.64, 0.86);
  const chinMesh = new THREE.Mesh(chinGeo, dna.pattern === 'siamese' ? markingMat : bellyMat);
  chinMesh.position.set(0, -headRadius * 0.09, headRadius * 0.17);
  jawPivot.add(chinMesh);

  // Inner mouth cavity & rosy tongue (visible smoothly while meowing!)
  const mouthOpenGroup = new THREE.Group();
  mouthOpenGroup.position.set(0, -headRadius * 0.275, headRadius * 0.96);
  mouthOpenGroup.visible = false;
  const mouthCavityMat = new THREE.MeshBasicMaterial({ color: 0x3b121c });
  const mouthCavityGeo = new THREE.SphereGeometry(headRadius * 0.115, 10, 8);
  mouthCavityGeo.scale(1.05, 0.88, 0.65);
  const mouthCavity = new THREE.Mesh(mouthCavityGeo, mouthCavityMat);
  mouthOpenGroup.add(mouthCavity);

  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xe87b92, roughness: 0.45 });
  const tongueGeo = new THREE.SphereGeometry(headRadius * 0.072, 8, 6);
  tongueGeo.scale(1.08, 0.42, 1.35);
  const tongue = new THREE.Mesh(tongueGeo, tongueMat);
  tongue.position.set(0, -headRadius * 0.045, headRadius * 0.035);
  mouthOpenGroup.add(tongue);
  headPivot.add(mouthOpenGroup);

  // Anchor inside cat's mouth for holding plucked fruits & potatoes realistically
  const mouthAnchor = new THREE.Group();
  mouthAnchor.position.set(0, -headRadius * 0.27, headRadius * 1.11);
  headPivot.add(mouthAnchor);

  // Delicate curved white whiskers (5 per side + 2 curved brow whiskers above each eye)
  for (const side of [-1, 1]) {
    const wSpecs = [
      { yOff: 0.04, len: 0.88, droop: -0.05, back: 0.16, zOff: 0.03 },
      { yOff: 0.015, len: 1.06, droop: -0.10, back: 0.24, zOff: 0.04 },
      { yOff: -0.012, len: 1.12, droop: -0.16, back: 0.28, zOff: 0.02 },
      { yOff: -0.040, len: 0.96, droop: -0.22, back: 0.22, zOff: 0.0 },
      { yOff: -0.068, len: 0.78, droop: -0.26, back: 0.18, zOff: -0.02 },
    ];
    for (const sp of wSpecs) {
      const origin = new THREE.Vector3(
        side * headRadius * 0.26,
        -headRadius * 0.22 + sp.yOff * headRadius,
        headRadius * (0.98 + sp.zOff),
      );
      const mid = new THREE.Vector3(
        side * headRadius * (0.26 + sp.len * 0.56),
        origin.y + sp.droop * headRadius * 0.25,
        origin.z - sp.back * headRadius * 0.45,
      );
      const tip = new THREE.Vector3(
        side * headRadius * (0.26 + sp.len),
        origin.y + sp.droop * headRadius,
        origin.z - sp.back * headRadius * 1.15,
      );
      headPivot.add(createCurvedWhisker(origin, mid, tip, 0.0046, whiskerMat));
    }

    // 2 fine curved brow whiskers above each eye
    for (let b = 0; b < 2; b++) {
      const origin = new THREE.Vector3(
        side * headRadius * (0.28 + b * 0.10),
        headRadius * (0.28 + b * 0.02),
        headRadius * 0.80,
      );
      const mid = new THREE.Vector3(
        origin.x + side * headRadius * 0.18,
        origin.y + headRadius * 0.19,
        origin.z - headRadius * 0.02,
      );
      const tip = new THREE.Vector3(
        origin.x + side * headRadius * 0.34,
        origin.y + headRadius * 0.26,
        origin.z - headRadius * 0.18,
      );
      headPivot.add(createCurvedWhisker(origin, mid, tip, 0.0038, whiskerMat));
    }
  }

  // --- 4. Feline Eyes (exact original golden almond eyes for existing cats; unique stylized for future cats) ---
  const buildEye = (side: -1 | 1): THREE.Mesh => {
    const eyeGroup = new THREE.Group();
    const eyeSize = morph ? morph.eyeSize : 1.0;
    const eyeSpacing = morph ? morph.eyeSpacing : 0.45;
    const eyeSlant = morph ? morph.eyeSlant : 0.26;
    const eyeRound = morph ? morph.eyeRoundness : 0.76;
    const pupilW = morph ? morph.pupilWidth : 0.36;
    const eyeR = headRadius * (morph ? 0.265 * eyeSize : 0.275);
    eyeGroup.position.set(side * headRadius * eyeSpacing, headRadius * 0.11, headRadius * 0.83);
    eyeGroup.rotation.set(0.04, side * 0.26, side * eyeSlant);

    const linerGeo = new THREE.TorusGeometry(eyeR * 0.96, eyeR * 0.105, 8, 24);
    linerGeo.scale(morph ? 1.18 : 1.20, morph ? eyeRound * 1.02 : 0.78, 0.52);
    const liner = new THREE.Mesh(linerGeo, darkRimMat);
    liner.position.z = eyeR * 0.30;
    eyeGroup.add(liner);

    const tearGeo = new THREE.SphereGeometry(eyeR * 0.13, 6, 6);
    const tear = new THREE.Mesh(tearGeo, darkRimMat);
    tear.position.set(-side * eyeR * 1.12, -eyeR * 0.14, eyeR * 0.30);
    eyeGroup.add(tear);

    const wingGeo = new THREE.ConeGeometry(
      eyeR * 0.10,
      eyeR * (morph ? 0.28 + eyeSlant * 0.32 : 0.34),
      5,
    );
    wingGeo.rotateZ(-side * Math.PI * 0.42);
    wingGeo.scale(1.0, 0.65, 0.42);
    const wing = new THREE.Mesh(wingGeo, darkRimMat);
    wing.position.set(side * eyeR * 1.15, eyeR * 0.08, eyeR * 0.26);
    eyeGroup.add(wing);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.96, 16, 12), scleraMat);
    sclera.scale.set(morph ? 1.15 : 1.16, eyeRound, 0.52);
    eyeGroup.add(sclera);

    const irisGeo = new THREE.CircleGeometry(eyeR * 0.80, 28);
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.scale.set(morph ? 1.05 : 1.06, morph ? Math.min(1.0, eyeRound + 0.14) : 0.88, 1);
    iris.position.z = eyeR * 0.51;
    eyeGroup.add(iris);

    const pupilGeo = new THREE.CircleGeometry(eyeR * 0.56, 20);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(pupilW, morph ? 1.04 : 1.06, 1);
    pupil.rotation.z = -side * eyeSlant;
    pupil.position.z = eyeR * 0.54;
    eyeGroup.add(pupil);

    // Crisp dual glossy corneal catchlights for soulful enchanting sparkle
    const glint = new THREE.Mesh(new THREE.CircleGeometry(eyeR * 0.16, 10), catchlightMat);
    glint.position.set(-side * eyeR * 0.24, eyeR * 0.20, eyeR * 0.565);
    eyeGroup.add(glint);

    const glint2 = new THREE.Mesh(new THREE.CircleGeometry(eyeR * 0.075, 8), catchlightMat);
    glint2.position.set(side * eyeR * 0.22, -eyeR * 0.16, eyeR * 0.565);
    eyeGroup.add(glint2);

    // Glossy wet corneal dome catching live Sun/Moon/sky reflections
    const corneaGeo = new THREE.SphereGeometry(eyeR * 0.99, 16, 12);
    corneaGeo.scale(morph ? 1.15 : 1.16, eyeRound, 0.56);
    const cornea = new THREE.Mesh(corneaGeo, corneaMat);
    cornea.position.z = eyeR * 0.03;
    eyeGroup.add(cornea);

    // Smooth curved eyelid shell closing cleanly along the slanted almond eye angle
    const lidGeo = new THREE.SphereGeometry(eyeR * 1.06, 16, 10);
    lidGeo.scale(1.22, 0.86, 0.72);
    const eyelid = new THREE.Mesh(lidGeo, eyelidMat);
    const openY = eyeR * 0.86;
    eyelid.position.set(0, openY, eyeR * 0.20);
    eyelid.userData.openY = openY;
    eyelid.scale.y = 0.04;
    eyeGroup.add(eyelid);

    headPivot.add(eyeGroup);
    return eyelid;
  };

  const eyelidLeft = buildEye(-1);
  const eyelidRight = buildEye(1);

  // --- 5. Realistic Sculpted Concave Wildcat Ears + Inner Fur Tufts + Lynx Tip Tufts ---
  const buildEar = (side: -1 | 1): THREE.Group => {
    const earPivot = new THREE.Group();
    const spreadX = headRadius * 0.54 * p.earSpread;
    earPivot.position.set(side * spreadX, headRadius * 0.66, headRadius * 0.06);
    const restZ = -side * (0.19 + dna.animation.earRestTilt) + (side === -1 ? dna.animation.earAsymmetry * 0.35 : 0);
    const restX = 0.08;
    earPivot.rotation.set(restX, side * 0.22, restZ);
    earPivot.userData.restZ = restZ;
    earPivot.userData.restX = restX;

    const earH = 0.44 * earScaleEff;
    const earW = 0.27 * earScaleEff * (morph ? morph.earWidthScale : 1.0);
    const earD = 0.11 * earScaleEff;

    // Outer concave curved shell (original curve for existing cats; unique for future cats)
    const earTipRound = morph ? morph.earTipRoundness : null;
    const outerGeo = createConcaveEarGeometry(earW, earH, earD, false, earTipRound);
    const outerMesh = new THREE.Mesh(outerGeo, earOuterMat);
    outerMesh.castShadow = true;
    outerMesh.receiveShadow = true;
    earPivot.add(outerMesh);

    // Subtle soft rounded inner concave pink-beige pinna
    const innerGeo = createConcaveEarGeometry(earW, earH, earD, true, earTipRound);
    const innerMesh = new THREE.Mesh(innerGeo, innerEarMat);
    innerMesh.position.z = 0.008;
    innerMesh.receiveShadow = true;
    earPivot.add(innerMesh);

    // Delicate pale inner ear fur tufts fanning gently across lower inner edge
    for (let t = 0; t < 3; t++) {
      const tuftGeo = new THREE.ConeGeometry(earW * 0.075, earH * (0.28 + t * 0.05), 4);
      tuftGeo.scale(0.45, 1.0, 0.35);
      const tuft = new THREE.Mesh(tuftGeo, innerTuftMat);
      tuft.position.set(
        -side * earW * (0.22 - t * 0.05),
        earH * (0.18 + t * 0.11),
        earD * 0.22,
      );
      tuft.rotation.z = -side * (0.72 - t * 0.12);
      earPivot.add(tuft);
    }

    // Crisp multi-strand jet-black lynx ear-tip tufts
    const blackTuftMat = new THREE.MeshStandardMaterial({
      color: 0x0a0908,
      roughness: 0.84,
      metalness: 0.02,
    });
    const tuftSpecs = morph
      ? [
          { ox: 0, oy: 0.95, mx: 0.06, my: 0.95 + 0.20 * morph.earTuftLength, tx: 0.15, ty: 0.95 + 0.37 * morph.earTuftLength, r: 0.054 },
          { ox: -side * 0.03, oy: 0.93, mx: 0.01, my: 0.93 + 0.17 * morph.earTuftLength, tx: 0.04, ty: 0.93 + 0.31 * morph.earTuftLength, r: 0.036 },
          { ox: side * 0.03, oy: 0.91, mx: 0.10, my: 0.91 + 0.16 * morph.earTuftLength, tx: 0.19, ty: 0.91 + 0.27 * morph.earTuftLength, r: 0.034 },
        ]
      : [
          { ox: 0, oy: 0.95, mx: 0.06, my: 1.15, tx: 0.15, ty: 1.32, r: 0.054 },
          { ox: -side * 0.03, oy: 0.93, mx: 0.01, my: 1.10, tx: 0.04, ty: 1.24, r: 0.036 },
          { ox: side * 0.03, oy: 0.91, mx: 0.10, my: 1.07, tx: 0.19, ty: 1.18, r: 0.034 },
        ];
    for (const sp of tuftSpecs) {
      const tipCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(sp.ox * earW, earH * sp.oy, 0),
        new THREE.Vector3(side * earW * sp.mx, earH * sp.my, -earD * 0.04),
        new THREE.Vector3(side * earW * sp.tx, earH * sp.ty, -earD * 0.08),
      );
      const tipGeo = new THREE.TubeGeometry(tipCurve, 6, earW * sp.r, 5, false);
      const tipPos = tipGeo.attributes.position as THREE.BufferAttribute;
      const tv = new THREE.Vector3();
      const tc = new THREE.Vector3();
      for (let i = 0; i <= 6; i++) {
        const tt = i / 6;
        tipCurve.getPoint(tt, tc);
        const sh = 1 - tt * 0.88;
        for (let j = 0; j < 6; j++) {
          const idx = i * 6 + j;
          if (idx >= tipPos.count) break;
          tv.fromBufferAttribute(tipPos, idx);
          tv.sub(tc).multiplyScalar(sh).add(tc);
          tipPos.setXYZ(idx, tv.x, tv.y, tv.z);
        }
      }
      tipGeo.computeVertexNormals();
      const tipTuft = new THREE.Mesh(tipGeo, blackTuftMat);
      earPivot.add(tipTuft);
    }

    headPivot.add(earPivot);
    return earPivot;
  };

  const earLeftPivot = buildEar(-1);
  const earRightPivot = buildEar(1);

  // --- 6. Athletic Articulated Legs (muscular haunches + lean forearms + 4-toed paws) ---
  const legs: CatLegRig[] = [];
  const legConfig: Array<{ x: number; z: number; isFront: boolean; isLeft: boolean }> = [
    { x: -torsoRadius * 0.58, z: torsoBodyLen * 0.30, isFront: true, isLeft: true },
    { x: torsoRadius * 0.58, z: torsoBodyLen * 0.30, isFront: true, isLeft: false },
    { x: -torsoRadius * 0.62, z: -torsoBodyLen * 0.30, isFront: false, isLeft: true },
    { x: torsoRadius * 0.62, z: -torsoBodyLen * 0.30, isFront: false, isLeft: false },
  ];

  const legColorMat = dna.pattern === 'siamese' ? markingMat : furMat;
  const pawMat = dna.pattern === 'tuxedo' || dna.pattern === 'bicolor' ? bellyMat : legColorMat;

  for (const cfg of legConfig) {
    const upperPivot = new THREE.Group();
    const attachY = cfg.isFront ? legAttachY : legAttachY + torsoRadius * 0.08;
    upperPivot.position.set(cfg.x, attachY, cfg.z);
    const upperRestX = cfg.isFront ? 0.06 : 0.16;
    const lowerRestX = cfg.isFront ? -0.06 : -0.18;
    upperPivot.rotation.x = upperRestX;
    torsoMesh.add(upperPivot);

    if (cfg.isFront) {
      // Lean athletic front upper arm
      const upperR = 0.098 * buildEff;
      const upperGeo = new THREE.CapsuleGeometry(upperR, upperLegLen * 0.58, 8, 12);
      upperGeo.scale(0.88, 1.0, 1.08);
      const upperMesh = new THREE.Mesh(upperGeo, legColorMat);
      upperMesh.position.y = -upperLegLen * 0.44;
      upperMesh.castShadow = true;
      upperMesh.receiveShadow = true;
      upperPivot.add(upperMesh);
    } else {
      // Muscular rounded feline hind thigh / haunch (signature wildcat profile!)
      const thighGeo = new THREE.SphereGeometry(torsoRadius * 0.56, 14, 12);
      thighGeo.scale(0.62, 1.12, 1.08);
      const thighMesh = new THREE.Mesh(thighGeo, legColorMat);
      thighMesh.position.set(cfg.isLeft ? -0.02 : 0.02, -upperLegLen * 0.24, -0.04);
      thighMesh.rotation.x = 0.28;
      thighMesh.castShadow = true;
      thighMesh.receiveShadow = true;
      upperPivot.add(thighMesh);

      // Tapered gaskin sweeping toward the hock joint
      const upperR = 0.098 * buildEff;
      const gaskinGeo = new THREE.CapsuleGeometry(upperR, upperLegLen * 0.54, 8, 12);
      gaskinGeo.scale(0.84, 1.0, 1.06);
      const gaskin = new THREE.Mesh(gaskinGeo, legColorMat);
      gaskin.position.set(0, -upperLegLen * 0.50, -0.04);
      gaskin.rotation.x = -0.16;
      gaskin.castShadow = true;
      gaskin.receiveShadow = true;
      upperPivot.add(gaskin);
    }

    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, -upperLegLen * 0.88, cfg.isFront ? 0 : -0.05);
    lowerPivot.rotation.x = lowerRestX;
    upperPivot.add(lowerPivot);

    const lowerR = 0.072 * buildEff;
    const lowerGeo = new THREE.CapsuleGeometry(lowerR, lowerLegLen * 0.58, 8, 12);
    lowerGeo.scale(0.90, 1.0, 1.04);
    const lowerMesh = new THREE.Mesh(lowerGeo, legColorMat);
    lowerMesh.position.y = -lowerLegLen * 0.42;
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    lowerPivot.add(lowerMesh);

    // Sculpted feline paw with 4 distinct rounded toe lobes
    const pawGroup = new THREE.Group();
    pawGroup.position.set(0, -lowerLegLen * 0.82, lowerR * 0.48);

    const metacarpalGeo = new THREE.SphereGeometry(pawRadius, 12, 10);
    metacarpalGeo.scale(1.02, 0.58, 1.12);
    const pawMain = new THREE.Mesh(metacarpalGeo, pawMat);
    pawMain.castShadow = true;
    pawMain.receiveShadow = true;
    pawGroup.add(pawMain);

    const toeGeo = new THREE.SphereGeometry(pawRadius * 0.42, 8, 6);
    toeGeo.scale(0.84, 0.72, 1.18);
    const toeOffsets = [-0.62, -0.22, 0.22, 0.62];
    for (let ti = 0; ti < toeOffsets.length; ti++) {
      const ox = toeOffsets[ti] * pawRadius;
      const oz = (ti === 1 || ti === 2 ? 0.84 : 0.66) * pawRadius;
      const toe = new THREE.Mesh(toeGeo, pawMat);
      toe.position.set(ox, -pawRadius * 0.14, oz);
      toe.castShadow = true;
      toe.receiveShadow = true;
      pawGroup.add(toe);
    }

    // Soft central dark paw pad underneath
    const padGeo = new THREE.SphereGeometry(pawRadius * 0.54, 8, 6);
    padGeo.scale(1.12, 0.28, 1.06);
    const padMesh = new THREE.Mesh(padGeo, pawPadMat);
    padMesh.position.set(0, -pawRadius * 0.52, pawRadius * 0.08);
    pawGroup.add(padMesh);

    lowerPivot.add(pawGroup);

    legs.push({
      upperPivot,
      lowerPivot,
      restLocalPos: upperPivot.position.clone(),
      isFront: cfg.isFront,
      isLeft: cfg.isLeft,
      upperRestX,
      lowerRestX,
    });
  }

  // --- 7. 4-Segment Tail (exact original long ringed tail for existing cats; 4 graceful styles for future cats) ---
  let styleLenMult = 1.0;
  let radiiMult: [number, number, number, number, number] = [1.0, 0.88, 0.76, 0.64, 0.50];
  let tailBaseCurlX = 0;
  const tailRestLift = morph ? morph.tailRestLift : -0.78;
  const tailStyle = morph ? morph.tailStyle : null;

  if (tailStyle === 'long_whip') {
    styleLenMult = 1.18;
    radiiMult = [0.86, 0.72, 0.60, 0.48, 0.36];
    tailBaseCurlX = -0.05;
  } else if (tailStyle === 'plume') {
    styleLenMult = 1.04;
    radiiMult = [1.08, 1.54, 1.60, 1.24, 0.76];
    tailBaseCurlX = 0.08;
  } else if (tailStyle === 'curled_sabre') {
    styleLenMult = 1.02;
    radiiMult = [1.12, 1.02, 0.90, 0.78, 0.58];
    tailBaseCurlX = 0.28;
  } else if (tailStyle === 'slender_tuft') {
    styleLenMult = 1.14;
    radiiMult = [0.78, 0.66, 0.56, 0.54, 0.50];
    tailBaseCurlX = 0.14;
  }

  const segLen = (morph ? 0.33 : 0.34) * tailLenEff * styleLenMult;
  const tailBaseR = 0.072 * tailThickEff;
  const tailColorMat = dna.pattern === 'siamese' ? markingMat : tailMat;

  const buildTailSeg = (rTop: number, rBot: number, len: number, mat: THREE.Material) => {
    const grp = new THREE.Group();
    const geo = new THREE.CylinderGeometry(rTop, rBot, len, 12);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = len * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);

    const joint = new THREE.Mesh(new THREE.SphereGeometry(Math.max(rTop, rBot * 0.92), 10, 8), mat);
    joint.position.y = len;
    joint.castShadow = true;
    joint.receiveShadow = true;
    grp.add(joint);
    return grp;
  };

  const tailSeg1 = buildTailSeg(tailBaseR * radiiMult[1], tailBaseR * radiiMult[0], segLen, tailColorMat);
  tailSeg1.position.set(0, torsoRadius * 0.42, -torsoBodyLen * 0.47);
  tailSeg1.rotation.x = morph ? tailRestLift : -0.82;
  torsoMesh.add(tailSeg1);

  const tailSeg2 = buildTailSeg(tailBaseR * radiiMult[2], tailBaseR * radiiMult[1], segLen, tailColorMat);
  tailSeg2.position.set(0, segLen * 0.95, 0);
  tailSeg1.add(tailSeg2);

  const tailSeg3 = buildTailSeg(tailBaseR * radiiMult[3], tailBaseR * radiiMult[2], segLen, tailColorMat);
  tailSeg3.position.set(0, segLen * 0.95, 0);
  tailSeg2.add(tailSeg3);

  const blackTailTipMat = new THREE.MeshStandardMaterial({
    color: 0x0d0b0a,
    roughness: 0.82,
    metalness: 0.02,
  });
  const tailTipMat = dna.pattern === 'tuxedo' || dna.pattern === 'bicolor' ? bellyMat : blackTailTipMat;
  const tailSeg4 = buildTailSeg(tailBaseR * radiiMult[4], tailBaseR * radiiMult[3], segLen * 0.92, tailTipMat);
  tailSeg4.position.set(0, segLen * 0.95, 0);
  if (tailStyle === 'slender_tuft') {
    const tuftPlume = new THREE.Mesh(new THREE.SphereGeometry(tailBaseR * 1.15, 10, 8), tailTipMat);
    tuftPlume.scale.set(0.92, 1.48, 0.92);
    tuftPlume.position.set(0, segLen * 0.90, 0);
    tuftPlume.castShadow = true;
    tailSeg4.add(tuftPlume);
  }
  tailSeg3.add(tailSeg4);

  // --- Contact shadow blob disabled: cats cast real directional shadows from Sun & Moon ---
  const shadowGeo = new THREE.PlaneGeometry(torsoRadius * 4.2 * effScale, torsoBodyLen * 1.95 * effScale);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.04;
  contactShadow.visible = false;

  // --- Nametag & Chat Bubble (visible on ALL cats including your own!) ---
  void isLocalPlayer;
  const nameSprite = createNametagSprite(dna.name, c.primary);
  const tagY = (torsoBaseY + torsoRadius * 0.7 + neckLen + headRadius * 2.1) * effScale + 0.52;
  nameSprite.position.set(0, tagY, 0);
  nameSprite.visible = true;
  root.add(nameSprite);

  const chatSprite = createChatBubbleSprite('...');
  chatSprite.position.set(0, tagY + 0.78, 0);
  root.add(chatSprite);

  const collider: CatColliderMetrics = {
    bodyRadius: torsoRadius * effScale * 1.02 * torsoBroad,
    bodyHalfLength: (torsoBodyLen * 0.52) * effScale,
    headRadius: headRadius * effScale,
    hipHeight: hipHeight * effScale,
    pawBasePositions: legConfig.map((l) => ({
      x: l.x * effScale,
      z: l.z * effScale,
    })),
    boundingHeight: (torsoBaseY + torsoRadius * 0.7 + neckLen + headRadius * 1.75) * effScale,
  };

  const baseShadowW = torsoRadius * 4.2 * effScale;
  const baseShadowL = torsoBodyLen * 1.95 * effScale;
  const initialGrowthScale = computeCatGrowthScale(dna.bornAt, dna.isBabyStart, Date.now(), 0);

  return {
    dna,
    root,
    tiltPivot,
    bodyGroup,
    torsoMesh,
    neckPivot,
    headPivot,
    jawPivot,
    mouthOpenGroup,
    mouthAnchor,
    earLeftPivot,
    earRightPivot,
    eyelidLeft,
    eyelidRight,
    legs,
    tailSegments: [tailSeg1, tailSeg2, tailSeg3, tailSeg4],
    contactShadow,
    nameSprite,
    chatSprite,
    chatHideTimeout: null,
    collider,
    animState: {
      gaitPhase: dna.animation.tailPhaseOffset,
      prevSinFront: 0,
      prevSinBack: 0,
      blinkTimer: dna.animation.blinkIntervalSec * (0.4 + Math.random() * 0.6),
      blinkProgress: 0,
      isDoubleBlink: false,
      earTwitchTimer: dna.animation.earTwitchInterval * (0.4 + Math.random() * 0.6),
      earTwitchTarget: 0,
      earTwitchEnergy: 0,
      landSquash: 0,
      airStretch: 0,
      meowMouthTimer: 0,
      meowDuration: 0.62,
      scratchTimer: 0,
      scratchDuration: 0.42,
      scratchVariant: Math.abs(dna.patternSeed) % 4,
      angryTimer: 0,
      currentPitchSlope: 0,
      currentRollSlope: 0,
      torsoBaseY,
      growthScale: initialGrowthScale,
      baseTagY: tagY,
      baseShadowW,
      baseShadowL,
      tailRestLift,
      tailBaseCurlX,
    },
    texturesToDispose,
  };
}

export function triggerCatMeowAnimation(rig: CatRig, durationSec = 0.62): void {
  const dur = Math.max(0.48, Math.min(1.4, durationSec));
  rig.animState.meowDuration = dur;
  rig.animState.meowMouthTimer = dur;
}

export function setCatHeldItem(rig: CatRig, item: HeldItemState | null): void {
  // Dispose previous held item meshes cleanly
  while (rig.mouthAnchor.children.length > 0) {
    const child = rig.mouthAnchor.children[0];
    rig.mouthAnchor.remove(child);
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
        else mat.dispose();
      }
    });
  }
  if (!item) return;

  const heldGroup = new THREE.Group();
  if (item.itemType === 'potato') {
    const potatoMat = new THREE.MeshStandardMaterial({ color: 0xb0844f, roughness: 0.90, metalness: 0.02 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x6b4b2a, roughness: 0.92 });
    const tuberGeo = new THREE.SphereGeometry(0.145, 12, 10);
    tuberGeo.scale(1.38, 0.88, 0.96);
    const tuber = new THREE.Mesh(tuberGeo, potatoMat);
    tuber.castShadow = true;
    heldGroup.add(tuber);
    // Tiny organic potato eyes
    for (let i = 0; i < 3; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), eyeMat);
      dot.position.set(-0.08 + i * 0.08, 0.07 - (i % 2) * 0.09, 0.11);
      heldGroup.add(dot);
    }
    heldGroup.position.set(0, -0.02, 0.08);
    heldGroup.rotation.set(0.1, 0.35, 0.18);
  } else {
    const fruitKind = item.fruitKind || 'peach';
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7f38, roughness: 0.68, side: THREE.DoubleSide });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4e3522, roughness: 0.86 });
    if (fruitKind === 'cherry') {
      const cMat = new THREE.MeshStandardMaterial({ color: 0xc9253f, roughness: 0.22, metalness: 0.05 });
      for (const side of [-1, 1]) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), cMat);
        berry.position.set(side * 0.078, -0.06, 0.05);
        berry.castShadow = true;
        heldGroup.add(berry);
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 5), stemMat);
        st.position.set(side * 0.042, 0.03, 0.05);
        st.rotation.z = side * 0.42;
        heldGroup.add(st);
      }
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), leafMat);
      leaf.scale.set(1.5, 0.22, 0.68);
      leaf.position.set(0.04, 0.09, 0.06);
      leaf.rotation.z = 0.35;
      heldGroup.add(leaf);
    } else if (fruitKind === 'plum') {
      const pMat = new THREE.MeshStandardMaterial({ color: 0x6f2d73, roughness: 0.34, metalness: 0.05 });
      const plum = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), pMat);
      plum.scale.set(0.95, 1.12, 0.95);
      plum.castShadow = true;
      heldGroup.add(plum);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 5), stemMat);
      st.position.set(0, 0.14, 0);
      heldGroup.add(st);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), leafMat);
      leaf.scale.set(1.4, 0.22, 0.68);
      leaf.position.set(0.06, 0.15, 0.01);
      leaf.rotation.z = 0.4;
      heldGroup.add(leaf);
      heldGroup.position.set(0, -0.02, 0.07);
    } else if (fruitKind === 'orange') {
      const oMat = new THREE.MeshStandardMaterial({ color: 0xf47b20, roughness: 0.56, metalness: 0.02 });
      const orange = new THREE.Mesh(new THREE.SphereGeometry(0.138, 12, 10), oMat);
      orange.scale.set(1.04, 0.96, 1.04);
      orange.castShadow = true;
      heldGroup.add(orange);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 5), stemMat);
      st.position.set(0, 0.125, 0);
      heldGroup.add(st);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), leafMat);
      leaf.scale.set(1.45, 0.22, 0.68);
      leaf.position.set(0.06, 0.13, 0.01);
      leaf.rotation.z = 0.38;
      heldGroup.add(leaf);
      heldGroup.position.set(0, -0.02, 0.08);
    } else if (fruitKind === 'lemon') {
      const lMat = new THREE.MeshStandardMaterial({ color: 0xf2d130, roughness: 0.52, metalness: 0.02 });
      const lemon = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), lMat);
      lemon.scale.set(1.26, 0.88, 0.88);
      lemon.castShadow = true;
      heldGroup.add(lemon);
      const tipGeo = new THREE.SphereGeometry(0.026, 7, 6);
      const tip = new THREE.Mesh(tipGeo, lMat);
      tip.position.set(0.138, 0, 0);
      heldGroup.add(tip);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6), leafMat);
      leaf.scale.set(1.4, 0.22, 0.65);
      leaf.position.set(-0.08, 0.095, 0.01);
      leaf.rotation.z = -0.36;
      heldGroup.add(leaf);
      heldGroup.position.set(0, -0.02, 0.08);
    } else {
      const peachMat = new THREE.MeshStandardMaterial({ color: 0xf28d57, roughness: 0.45, metalness: 0.02 });
      const peach = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 10), peachMat);
      peach.scale.set(1.06, 0.96, 1.0);
      peach.castShadow = true;
      heldGroup.add(peach);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 5), stemMat);
      st.position.set(0, 0.12, 0);
      heldGroup.add(st);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), leafMat);
      leaf.scale.set(1.4, 0.22, 0.68);
      leaf.position.set(0.06, 0.13, 0.01);
      leaf.rotation.z = 0.42;
      heldGroup.add(leaf);
      heldGroup.position.set(0, -0.02, 0.08);
    }
  }
  rig.mouthAnchor.add(heldGroup);
}

export interface CatPoseInput {
  delta: number;
  elapsed: number;
  horizontalSpeed: number;
  verticalVel: number;
  isGrounded: boolean;
  isRunning: boolean;
  isRagdoll: boolean;
  isFainted?: boolean;
  isClimbingTree?: boolean;
  climbPhase?: number;
  climbDir?: number;
  isSitting?: boolean;
  isSliding?: boolean;
  isBiting?: boolean;
  swingAngle?: number;
  swingVel?: number;
  isPumpingSwing?: boolean;
  emote: EmoteType | null;
  emoteTimeLeft: number;
  targetPitchSlope: number;
  targetRollSlope: number;
  onPawStep?: (isFront: boolean) => void;
}

/**
 * Updates fluid feline procedural animations unique to this cat:
 * - Natural blink cycle (interval, duration, occasional double blink)
 * - Asymmetric independent ear twitches
 * - Long 4-segment flowing S-wave ringed tail
 * - Smooth breathing, graceful neck balance & head tilt habit
 * - Two-segment articulated leg walk/trot/gallop synced to real ground speed
 */
export function updateCatAnimation(rig: CatRig, input: CatPoseInput): void {
  const { delta, elapsed, horizontalSpeed, verticalVel, isGrounded, isRunning, isRagdoll, emote } = input;
  const a = rig.dna.animation;
  const p = rig.dna.proportions;
  const s = rig.animState;

  // Unique graceful animation personality per cat:
  // - "Solene" has her own permanent, distinct, poised ballet-graceful signature style.
  // - Cats after the first (rig.dna.morphology) derive permanent unique traits from their DNA seed.
  // - The first cat (!rig.dna.morphology) has its own distinct, permanent, poised feline signature style.
  const isSolene = rig.dna.name.trim().toLowerCase() === 'solene';
  const hasUniqueStyle = Boolean(rig.dna.morphology);
  const seedHash = hasUniqueStyle ? Math.imul(rig.dna.seed ^ 0x45d9f3b, 0x45d9f3b) >>> 0 : 0;
  const trait = (shift: number): number =>
    hasUniqueStyle ? (((seedHash >>> shift) & 0xff) / 255) : 0.5;
  const earStylePhase = isSolene ? 1.32 : hasUniqueStyle ? trait(0) * Math.PI * 2 : 0.85;
  const earSwivelAmp = isSolene ? 0.044 : hasUniqueStyle ? 0.02 + trait(4) * 0.045 : 0.038;
  const earRunTuck = isSolene ? -0.105 : hasUniqueStyle ? -0.10 - trait(8) * 0.14 : -0.13;
  const earTwitchSpeed = isSolene ? 36 : hasUniqueStyle ? 30 + trait(12) * 20 : 32;
  const earRestXBias = isSolene ? 0.062 : hasUniqueStyle ? 0 : 0.045;
  const restEyelid = isSolene ? 0.048 : hasUniqueStyle ? 0.02 + trait(16) * 0.06 : 0.068;
  const gaitTempoScale = isSolene ? 0.90 : hasUniqueStyle ? 0.92 + trait(20) * 0.18 : 0.93;
  const gallopStyle = isSolene ? 0.16 : hasUniqueStyle ? trait(24) : 0.22; // 0 = sleek glide, 1 = lively bound
  const runLeanAmt = isSolene ? 0.148 : hasUniqueStyle ? 0.08 + (1 - gallopStyle) * 0.055 : 0.135;
  const tailCarriageShift = isSolene ? 0.23 : hasUniqueStyle ? (trait(2) - 0.5) * 0.28 : 0.17;
  const tailWaveLag = isSolene ? 0.92 : hasUniqueStyle ? 0.52 + trait(6) * 0.36 : 0.86;
  const tailCurlRunBias = isSolene ? 0.16 : hasUniqueStyle ? (trait(10) - 0.45) * 0.22 : 0.13;
  const walkStrideGrace = isSolene ? 0.47 : hasUniqueStyle ? 0.41 + trait(22) * 0.07 : 0.45;
  const bounceDampFirst = isSolene ? 0.82 : hasUniqueStyle ? 1.0 : 0.88;

  // --- 1. Unique Eye Blinking ---
  s.blinkTimer -= delta;
  if (s.blinkTimer <= 0 && s.blinkProgress === 0) {
    s.blinkProgress = 0.001;
    s.isDoubleBlink = Math.random() < a.doubleBlinkChance;
  }
  let eyelidClose = restEyelid;
  if (s.blinkProgress > 0) {
    const totalDur = s.isDoubleBlink ? a.blinkDurationSec * 2.25 : a.blinkDurationSec;
    s.blinkProgress += delta;
    const t = s.blinkProgress / a.blinkDurationSec;
    if (s.isDoubleBlink) {
      if (t <= 1.0) eyelidClose = Math.sin(t * Math.PI);
      else if (t >= 1.25 && t <= 2.25) eyelidClose = Math.sin((t - 1.25) * Math.PI);
    } else if (t <= 1.0) {
      eyelidClose = Math.sin(t * Math.PI);
    }
    if (s.blinkProgress >= totalDur) {
      s.blinkProgress = 0;
      s.blinkTimer = a.blinkIntervalSec * (0.7 + Math.random() * 0.6);
    }
  }
  const isNormalMeow = s.meowMouthTimer > 0 && s.angryTimer <= 0 && !input.isFainted;
  const meowT =
    s.meowMouthTimer > 0
      ? Math.max(0, Math.min(1, 1 - s.meowMouthTimer / Math.max(0.15, s.meowDuration)))
      : 0;
  const meowEnv = s.meowMouthTimer > 0 ? Math.sin(Math.pow(meowT, 0.72) * Math.PI) : 0;

  if (emote === 'sleep' || emote === 'purr' || input.isFainted) {
    eyelidClose = 0.94;
  } else if (s.angryTimer > 0 && eyelidClose < 0.28) {
    // Fierce slightly narrowed feline fighting gaze
    eyelidClose = 0.26;
  } else if (isNormalMeow) {
    eyelidClose = Math.max(eyelidClose, 0.36 * meowEnv);
  }
  const clampedClose = Math.max(0, Math.min(1, eyelidClose));
  const lidScaleY = 0.04 + clampedClose * 0.98;
  rig.eyelidLeft.scale.y = lidScaleY;
  rig.eyelidRight.scale.y = lidScaleY;
  const openY = (rig.eyelidLeft.userData.openY as number) || 0.08;
  rig.eyelidLeft.position.y = (1 - clampedClose) * openY;
  rig.eyelidRight.position.y = (1 - clampedClose) * openY;

  // Articulated jaw & rosy inner mouth animation synced cleanly to meow duration
  const jawOpen = s.meowMouthTimer > 0 ? meowEnv : 0;
  rig.jawPivot.rotation.x = jawOpen * (s.angryTimer > 0 ? 0.60 : 0.50);
  rig.mouthOpenGroup.visible = jawOpen > 0.08;
  if (rig.mouthOpenGroup.visible) {
    rig.mouthOpenGroup.scale.set(
      0.85 + jawOpen * 0.35,
      Math.max(0.2, jawOpen * 1.15),
      0.9,
    );
  }

  // --- 2. Unique Asymmetric Ear Twitches (or flattened airplane ears during fight!) ---
  s.earTwitchTimer -= delta;
  if (s.earTwitchTimer <= 0) {
    s.earTwitchTimer = a.earTwitchInterval * (0.65 + Math.random() * 0.7);
    s.earTwitchEnergy = 1.0;
    const pick = Math.random();
    s.earTwitchTarget = pick < 0.42 ? -1 : pick < 0.84 ? 1 : 0;
  }
  s.earTwitchEnergy = THREE.MathUtils.damp(s.earTwitchEnergy, 0, 12, delta);
  const twitchOsc = Math.sin(elapsed * earTwitchSpeed) * s.earTwitchEnergy * 0.26;
  const leftRestZ = rig.earLeftPivot.userData.restZ as number;
  const rightRestZ = rig.earRightPivot.userData.restZ as number;
  const earRestX = (rig.earLeftPivot.userData.restX as number) || 0.08;
  const angryFlat = s.angryTimer > 0 ? 1 : 0;
  const earIdleWaveL = Math.sin(elapsed * (0.62 + trait(14) * 0.48) + earStylePhase) * earSwivelAmp;
  const earIdleWaveR = Math.cos(elapsed * (0.58 + trait(18) * 0.46) + earStylePhase * 0.8) * earSwivelAmp;
  rig.earLeftPivot.rotation.z =
    leftRestZ +
    (s.earTwitchTarget <= 0 ? twitchOsc : 0) +
    earIdleWaveL +
    (angryFlat ? 0.52 : 0) +
    (input.isFainted ? 0.34 : 0) -
    (isNormalMeow ? 0.09 * meowEnv : 0);
  rig.earRightPivot.rotation.z =
    rightRestZ -
    (s.earTwitchTarget >= 0 ? twitchOsc : 0) -
    earIdleWaveR -
    (angryFlat ? 0.52 : 0) -
    (input.isFainted ? 0.34 : 0) +
    (isNormalMeow ? 0.09 * meowEnv : 0);
  rig.earLeftPivot.rotation.x =
    earRestX +
    earRestXBias +
    (isRunning ? earRunTuck : Math.sin(elapsed * (hasUniqueStyle ? 0.85 : 0.68) + earStylePhase) * 0.026) +
    (emote === 'sleep' || input.isFainted ? 0.24 : 0) +
    (angryFlat ? -0.45 : 0) +
    (isNormalMeow ? 0.20 * meowEnv : 0);
  rig.earRightPivot.rotation.x =
    earRestX +
    earRestXBias +
    (isRunning ? earRunTuck : Math.cos(elapsed * (hasUniqueStyle ? 0.80 : 0.64) + earStylePhase) * 0.026) +
    (emote === 'sleep' || input.isFainted ? 0.24 : 0) +
    (angryFlat ? -0.45 : 0) +
    (isNormalMeow ? 0.20 * meowEnv : 0);

  // --- 3. Smooth Slope Alignment Under Paws ---
  const slopeLambda = isGrounded ? 10 : 3.5;
  s.currentPitchSlope = THREE.MathUtils.damp(
    s.currentPitchSlope,
    isGrounded ? input.targetPitchSlope : Math.max(-0.42, Math.min(0.42, -verticalVel * 0.035)),
    slopeLambda,
    delta,
  );
  s.currentRollSlope = THREE.MathUtils.damp(
    s.currentRollSlope,
    isGrounded ? input.targetRollSlope : 0,
    slopeLambda,
    delta,
  );
  rig.tiltPivot.rotation.x = s.currentPitchSlope;
  rig.tiltPivot.rotation.z = s.currentRollSlope;

  // --- 4. Breathing & Landing Absorption ---
  s.landSquash = THREE.MathUtils.damp(s.landSquash, 0, 9.5, delta);
  const breathe = Math.sin(elapsed * a.breathingRate * Math.PI) * 0.022;
  const squashY = 1 - s.landSquash * 0.16 + breathe;
  const squashXZ = 1 + s.landSquash * 0.09 - breathe * 0.35;
  const baseScale = ((rig.bodyGroup.userData.effScale as number) || p.scale) * s.growthScale;
  rig.bodyGroup.scale.set(baseScale * squashXZ, baseScale * squashY, baseScale * squashXZ);
  const shScale = Math.max(0.5, s.growthScale);
  rig.contactShadow.scale.set(shScale, 1, shScale);
  rig.nameSprite.position.y = s.baseTagY * s.growthScale + 0.12;
  rig.chatSprite.position.y = s.baseTagY * s.growthScale + 0.88;

  if (s.meowMouthTimer > 0) {
    s.meowMouthTimer = Math.max(0, s.meowMouthTimer - delta);
  }
  if (s.angryTimer > 0) {
    s.angryTimer = Math.max(0, s.angryTimer - delta);
  }
  if (s.scratchTimer > 0) {
    s.scratchTimer = Math.max(0, s.scratchTimer - delta);
  }

  // --- 5. Ragdoll / Fainted / Scratching / Tree Climbing / Emotes / Locomotion Gait ---
  const torsoBaseY = s.torsoBaseY;
  const neckRestX = (rig.neckPivot.userData.restX as number) || 0.44;
  const headRestX = (rig.headPivot.userData.restX as number) || -0.36;

  if (input.isFainted) {
    // Limp side-lying knockout collapse with very gentle shallow breathing
    const sideSign = s.scratchVariant % 2 === 0 ? 1 : -1;
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(rig.torsoMesh.rotation.x, 0.14, 7, delta);
    rig.torsoMesh.rotation.z = THREE.MathUtils.damp(rig.torsoMesh.rotation.z, sideSign * Math.PI * 0.47, 7, delta);
    rig.torsoMesh.position.y = THREE.MathUtils.damp(rig.torsoMesh.position.y, 0.29, 7, delta);
    for (const leg of rig.legs) {
      leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, leg.isFront ? 0.48 : -0.36, 6, delta);
      leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, leg.isFront ? 0.42 : -0.32, 6, delta);
    }
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(rig.neckPivot.rotation.x, neckRestX + 0.18, 5, delta);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headRestX + 0.22, 5, delta);
    rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, sideSign * 0.38, 5, delta);
    const faintTail = Math.sin(elapsed * 0.9 + a.tailPhaseOffset) * 0.06;
    rig.tailSegments[0].rotation.set(-0.32, faintTail, 0.18 * sideSign);
    rig.tailSegments[1].rotation.set(0.08, faintTail * 0.6, 0.12 * sideSign);
    rig.tailSegments[2].rotation.set(0.08, 0, 0.10 * sideSign);
    rig.tailSegments[3].rotation.set(0.06, 0, 0.08 * sideSign);
    return;
  }

  if (s.scratchTimer > 0) {
    // Realistic fierce unique wildcat swipe/lunge (subtle variation per cat, never exaggerated)
    const t = 1 - s.scratchTimer / Math.max(0.15, s.scratchDuration);
    const snap = Math.sin(Math.min(1, t) * Math.PI);
    const v = s.scratchVariant;
    const bodyRear = v === 3 ? -0.32 * snap : -0.22 * snap;
    const bodyTwist = (v === 0 ? -0.14 : v === 1 ? 0.14 : v === 2 ? Math.sin(t * Math.PI * 2) * 0.13 : 0) * snap;

    rig.torsoMesh.rotation.x = bodyRear;
    rig.torsoMesh.rotation.z = bodyTwist;
    rig.torsoMesh.position.y = torsoBaseY + (v === 3 ? 0.18 : 0.08) * snap;

    // Front paw strike choreography based on unique cat combat style
    const fLeft = rig.legs[0];
    const fRight = rig.legs[1];
    const bLeft = rig.legs[2];
    const bRight = rig.legs[3];
    const leftStrike = v === 0 ? snap : v === 2 ? Math.max(0, Math.sin(t * Math.PI * 2)) : v === 3 ? snap * 0.9 : 0.15 * snap;
    const rightStrike = v === 1 ? snap : v === 2 ? Math.max(0, -Math.sin(t * Math.PI * 2)) : v === 3 ? snap * 0.9 : 0.15 * snap;

    fLeft.upperPivot.rotation.x = -0.15 - leftStrike * 1.15;
    fLeft.lowerPivot.rotation.x = 0.25 + leftStrike * 0.55;
    fRight.upperPivot.rotation.x = -0.15 - rightStrike * 1.15;
    fRight.lowerPivot.rotation.x = 0.25 + rightStrike * 0.55;
    bLeft.upperPivot.rotation.x = 0.34 + snap * 0.22;
    bLeft.lowerPivot.rotation.x = -0.38;
    bRight.upperPivot.rotation.x = 0.34 + snap * 0.22;
    bRight.lowerPivot.rotation.x = -0.38;

    rig.neckPivot.rotation.x = neckRestX + 0.26 * snap;
    rig.headPivot.rotation.x = headRestX - 0.12 * snap;
    rig.headPivot.rotation.z = a.headTiltHabit + bodyTwist * 0.65;

    // Whipping alert wildcat tail balance
    const whip = Math.sin(elapsed * 18 + a.tailPhaseOffset) * 0.42;
    rig.tailSegments[0].rotation.set(-1.12, whip, whip * 0.35);
    rig.tailSegments[1].rotation.set(0.18, whip * 0.9, 0);
    rig.tailSegments[2].rotation.set(0.22, whip * 0.85, 0);
    rig.tailSegments[3].rotation.set(0.18, whip * 0.8, 0);
    return;
  }

  if (input.isClimbingTree) {
    const cPh = input.climbPhase || 0;
    const cDir = input.climbDir ?? 1;
    // Vertical bark-clinging feline climb pose using each cat's unique tail & ear habits
    rig.torsoMesh.rotation.z = THREE.MathUtils.damp(rig.torsoMesh.rotation.z, Math.sin(cPh) * 0.08, 12, delta);
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(rig.torsoMesh.rotation.x, 0.14 * cDir, 10, delta);
    rig.torsoMesh.position.y = THREE.MathUtils.damp(rig.torsoMesh.position.y, torsoBaseY * 0.82, 12, delta);

    rig.legs.forEach((leg, i) => {
      const diag = i === 0 || i === 3 ? 0 : Math.PI;
      const pull = Math.sin(cPh + diag);
      const tuck = Math.max(0, Math.cos(cPh + diag));
      if (leg.isFront) {
        leg.upperPivot.rotation.x = -0.82 + pull * 0.56;
        leg.lowerPivot.rotation.x = 0.68 + tuck * 0.36;
      } else {
        leg.upperPivot.rotation.x = 0.64 - pull * 0.46;
        leg.lowerPivot.rotation.x = -0.58 - tuck * 0.32;
      }
    });

    const biteDip = input.isBiting ? 0.48 : 0;
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(rig.neckPivot.rotation.x, neckRestX - 0.18 + biteDip, 10, delta);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headRestX - 0.14 + biteDip * 0.6, 10, delta);
    rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, a.headTiltHabit * 0.6, 6, delta);

    // Long balancing tail angled away from bark while swaying uniquely
    const sway = Math.sin(elapsed * a.tailSwaySpeed * 1.4 + a.tailPhaseOffset) * a.tailSwayAmp * 0.9;
    rig.tailSegments[0].rotation.set(-0.55, sway, sway * 0.4);
    rig.tailSegments[1].rotation.set(0.28 + a.tailCurl * 0.25, sway * 0.7, 0);
    rig.tailSegments[2].rotation.set(0.24, sway * 0.8, 0);
    rig.tailSegments[3].rotation.set(0.18, sway * 0.9, 0);
    return;
  }

  if (input.isSitting) {
    const isOnSwing = input.swingAngle !== undefined || input.swingVel !== undefined;
    const swAng = input.swingAngle ?? 0;
    const swVel = input.swingVel ?? 0;
    // Right-hand rule on swing pivot X: neg angle/vel = swinging FORWARD (+Z)
    const fwdMom = THREE.MathUtils.clamp(-swVel / 4.2, -1, 1);
    const fwdPos = THREE.MathUtils.clamp(-swAng / 1.25, -1, 1);
    const swDrive = isOnSwing ? fwdPos * 0.62 + fwdMom * 0.38 : 0;
    const swAmp = isOnSwing
      ? THREE.MathUtils.clamp(Math.max(Math.abs(swAng) / 1.25, Math.abs(swVel) / 4.2), 0, 1)
      : 0;
    const swWind = isOnSwing ? THREE.MathUtils.clamp(Math.abs(swVel) / 4.5, 0, 1) : 0;
    const pumpExtra = isOnSwing && input.isPumpingSwing ? 0.16 : 0;

    // Cozy upright balanced seated pose on seesaws/ships; dynamic leg-pumping & lean on swings
    const sway = Math.sin(elapsed * (a.tailSwaySpeed + swWind * 1.4) + a.tailPhaseOffset) * a.tailSwayAmp * (0.65 + swAmp * 0.45);
    const targetTorsoX = isOnSwing
      ? -0.42 - swDrive * (0.28 + pumpExtra) + (swWind * 0.04)
      : -0.42;
    rig.torsoMesh.rotation.y = THREE.MathUtils.damp(rig.torsoMesh.rotation.y, 0, 14, delta);
    rig.torsoMesh.rotation.z = THREE.MathUtils.damp(rig.torsoMesh.rotation.z, isOnSwing ? sway * 0.08 : 0, 12, delta);
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(rig.torsoMesh.rotation.x, targetTorsoX, 13, delta);
    rig.torsoMesh.position.y = THREE.MathUtils.damp(
      rig.torsoMesh.position.y,
      torsoBaseY * (isOnSwing ? 0.68 - Math.abs(swDrive) * 0.04 : 0.68),
      12,
      delta,
    );
    rig.legs.forEach((leg) => {
      if (leg.isFront) {
        // Front paws hold steady & brace gently with the swing's acceleration
        const fUpper = isOnSwing ? -0.22 - swDrive * 0.24 - swWind * 0.08 : -0.18;
        const fLower = isOnSwing ? 0.30 + swDrive * 0.14 : 0.28;
        leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, fUpper, 14, delta);
        leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, fLower, 14, delta);
      } else {
        // Real swing pump: kick hind legs forward & out on upswing, tuck back on backswing!
        const kick = Math.max(0, swDrive);
        const tuck = Math.max(0, -swDrive);
        const bUpper = isOnSwing ? -1.05 - kick * (0.34 + pumpExtra * 0.8) + tuck * 0.28 : -1.05;
        const bLower = isOnSwing ? 1.32 - kick * (0.76 + pumpExtra * 0.6) + tuck * 0.18 : 1.32;
        leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, bUpper, 14, delta);
        leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, bLower, 14, delta);
      }
    });
    const meowLift = isNormalMeow ? meowEnv * 0.30 : 0;
    const headHorizonX = isOnSwing ? -swAng * 0.42 + swDrive * 0.14 : 0;
    rig.neckPivot.rotation.y = THREE.MathUtils.damp(rig.neckPivot.rotation.y, 0, 12, delta);
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(rig.neckPivot.rotation.x, neckRestX + 0.30 + meowLift + headHorizonX * 0.45, 11, delta);
    rig.headPivot.rotation.y = THREE.MathUtils.damp(rig.headPivot.rotation.y, 0, 12, delta);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headRestX - 0.08 - meowLift * 0.7 + headHorizonX * 0.55, 11, delta);
    rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, a.headTiltHabit * 0.35 + (isOnSwing ? sway * 0.09 : 0), 9, delta);
    if (isOnSwing) {
      // Wind-swept expressive tail trailing naturally behind the cat's motion
      const tailDrag = fwdMom * 0.48 + swWind * 0.16;
      const tailWhip = Math.sin(elapsed * (3.8 + swWind * 5.0) + a.tailPhaseOffset) * (0.10 + swAmp * 0.12);
      rig.tailSegments[0].rotation.set(-0.30 - tailDrag * 0.92, sway + tailWhip * 0.35, 0.06);
      rig.tailSegments[1].rotation.set(0.18 - tailDrag * 0.42, sway * 0.8 + tailWhip * 0.55, 0);
      rig.tailSegments[2].rotation.set(0.12 - tailDrag * 0.25, sway * 0.7 + tailWhip * 0.75, 0);
      rig.tailSegments[3].rotation.set(0.08 - tailDrag * 0.18, sway * 0.6 + tailWhip, 0);
    } else {
      rig.tailSegments[0].rotation.set(-0.26, sway, 0.08);
      rig.tailSegments[1].rotation.set(0.18, sway * 0.8, 0);
      rig.tailSegments[2].rotation.set(0.12, sway * 0.7, 0);
      rig.tailSegments[3].rotation.set(0.08, sway * 0.6, 0);
    }
    return;
  }

  if (input.isSliding) {
    // Joyful sleek tucked posture while whooshing down curved & straight slides!
    const stream = Math.sin(elapsed * 9 + a.tailPhaseOffset) * 0.18;
    rig.torsoMesh.rotation.z = THREE.MathUtils.damp(rig.torsoMesh.rotation.z, stream * 0.22, 10, delta);
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(rig.torsoMesh.rotation.x, 0.12, 12, delta);
    rig.torsoMesh.position.y = THREE.MathUtils.damp(rig.torsoMesh.position.y, torsoBaseY * 0.56, 12, delta);
    rig.legs.forEach((leg) => {
      if (leg.isFront) {
        leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, -0.92, 12, delta);
        leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, 0.42, 12, delta);
      } else {
        leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, 0.88, 12, delta);
        leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, -0.35, 12, delta);
      }
    });
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(rig.neckPivot.rotation.x, neckRestX - 0.16, 10, delta);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headRestX + 0.08, 10, delta);
    rig.tailSegments[0].rotation.set(-1.35, stream, stream * 0.3);
    rig.tailSegments[1].rotation.set(0.05, stream * 0.8, 0);
    rig.tailSegments[2].rotation.set(0.08, stream * 0.7, 0);
    rig.tailSegments[3].rotation.set(0.08, stream * 0.6, 0);
    return;
  }

  if (isRagdoll) {
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(rig.torsoMesh.rotation.x, 0.35, 8, delta);
    rig.torsoMesh.rotation.z = THREE.MathUtils.damp(rig.torsoMesh.rotation.z, Math.PI * 0.48, 8, delta);
    rig.torsoMesh.position.y = THREE.MathUtils.damp(rig.torsoMesh.position.y, 0.34, 8, delta);
    for (const leg of rig.legs) {
      leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, 0.55 * (leg.isFront ? 1 : -1), 7, delta);
      leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, 0.35, 7, delta);
    }
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(rig.neckPivot.rotation.x, neckRestX - 0.32, 6, delta);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headRestX, 6, delta);
    rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, 0.32, 6, delta);
    rig.tailSegments[0].rotation.z = Math.sin(elapsed * 2.2 + a.tailPhaseOffset) * 0.22;
    return;
  }

  if (emote === 'sleep') {
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(rig.torsoMesh.rotation.x, 0.08, 6, delta);
    rig.torsoMesh.rotation.z = THREE.MathUtils.damp(rig.torsoMesh.rotation.z, 0.14, 6, delta);
    rig.torsoMesh.position.y = THREE.MathUtils.damp(rig.torsoMesh.position.y, 0.34, 6, delta);
    for (const leg of rig.legs) {
      leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, leg.isFront ? -1.15 : 1.05, 6, delta);
      leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, leg.isFront ? 1.55 : -1.2, 6, delta);
    }
    rig.neckPivot.rotation.x = THREE.MathUtils.damp(rig.neckPivot.rotation.x, neckRestX + 0.50, 5, delta);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headRestX + 0.16, 5, delta);
    rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, 0.30, 5, delta);
    rig.tailSegments[0].rotation.set(-0.22, 0.48, 0.26);
    rig.tailSegments[1].rotation.set(0.08, 0.44, 0.18);
    rig.tailSegments[2].rotation.set(0.08, 0.38, 0.16);
    rig.tailSegments[3].rotation.set(0.08, 0.34, 0.14);
    return;
  }

  if (emote === 'dance') {
    rig.torsoMesh.rotation.z = Math.sin(elapsed * 10) * 0.14;
    rig.torsoMesh.rotation.x = Math.sin(elapsed * 5) * 0.05;
    rig.torsoMesh.position.y = torsoBaseY + Math.abs(Math.sin(elapsed * 10)) * 0.18;
    rig.legs.forEach((leg, i) => {
      const ph = elapsed * 10 + i * Math.PI * 0.5;
      leg.upperPivot.rotation.x = leg.upperRestX + Math.sin(ph) * 0.46;
      leg.lowerPivot.rotation.x = leg.lowerRestX + Math.max(0, Math.cos(ph)) * 0.52;
    });
    rig.headPivot.rotation.z = -Math.sin(elapsed * 10) * 0.18;
    rig.tailSegments[0].rotation.z = Math.sin(elapsed * 10) * 0.46;
    return;
  }

  // Normal standing / walking / trotting / galloping / jumping
  rig.torsoMesh.rotation.z = THREE.MathUtils.damp(rig.torsoMesh.rotation.z, 0, 10, delta);
  const movingAmount = Math.min(1, horizontalSpeed / (isRunning ? 10.5 : 5.5));

  if (!isGrounded) {
    // Fluid airborne feline jump arc with long streaming tail
    const upStretch = Math.max(-1, Math.min(1, verticalVel / 10));
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(rig.torsoMesh.rotation.x, -upStretch * 0.24, 10, delta);
    rig.torsoMesh.position.y = THREE.MathUtils.damp(rig.torsoMesh.position.y, torsoBaseY + 0.08, 8, delta);

    rig.legs.forEach((leg) => {
      const targetUpper = leg.isFront ? -0.68 - upStretch * 0.28 : 0.78 + upStretch * 0.22;
      const targetLower = leg.isFront ? 0.52 : -0.50;
      leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, targetUpper, 10, delta);
      leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, targetLower, 10, delta);
    });
    rig.tailSegments[0].rotation.x = THREE.MathUtils.damp(rig.tailSegments[0].rotation.x, -1.25, 6, delta);
    rig.tailSegments[1].rotation.x = THREE.MathUtils.damp(rig.tailSegments[1].rotation.x, -0.18, 6, delta);
    rig.tailSegments[2].rotation.x = THREE.MathUtils.damp(rig.tailSegments[2].rotation.x, 0.06, 6, delta);
    rig.tailSegments[3].rotation.x = THREE.MathUtils.damp(rig.tailSegments[3].rotation.x, 0.14, 6, delta);
  } else if (movingAmount > 0.04) {
    const freq = (isRunning ? 1.55 : 1.75) * gaitTempoScale;
    s.gaitPhase += delta * (horizontalSpeed * freq + 1.5);

    const amp = (isRunning ? 0.68 + gallopStyle * 0.10 : walkStrideGrace) * (0.4 + movingAmount * 0.6);
    const bounce = Math.abs(Math.sin(s.gaitPhase)) * (isRunning ? 0.13 + gallopStyle * 0.05 : 0.048 + trait(22) * 0.015) * movingAmount * a.gaitBounceFactor * bounceDampFirst;
    rig.torsoMesh.position.y = THREE.MathUtils.damp(rig.torsoMesh.position.y, torsoBaseY + bounce, 14, delta);

    if (isRunning) {
      const pairOffset = 0.32 + gallopStyle * 0.30; // sleek glide vs lively feline bound
      const hindOffset = Math.PI * (0.78 + trait(26) * 0.14);
      const frontL = Math.sin(s.gaitPhase);
      const frontR = Math.sin(s.gaitPhase + pairOffset);
      const backL = Math.sin(s.gaitPhase + hindOffset);
      const backR = Math.sin(s.gaitPhase + hindOffset + pairOffset);
      const phases = [frontL, frontR, backL, backR];

      rig.torsoMesh.rotation.x = Math.sin(s.gaitPhase) * runLeanAmt * movingAmount;

      rig.legs.forEach((leg, i) => {
        const ph = phases[i];
        leg.upperPivot.rotation.x = leg.upperRestX + ph * amp;
        leg.lowerPivot.rotation.x =
          leg.lowerRestX +
          Math.max(0, -Math.cos(s.gaitPhase + (i >= 2 ? 2.6 : 0))) * (leg.isFront ? 0.78 : -0.42) * movingAmount;
      });

      if (s.prevSinFront <= 0 && frontL > 0 && input.onPawStep) input.onPawStep(true);
      if (s.prevSinBack <= 0 && backL > 0 && input.onPawStep) input.onPawStep(false);
      s.prevSinFront = frontL;
      s.prevSinBack = backL;
    } else {
      const walkLag = 0.08 + trait(28) * 0.12;
      const dA = Math.sin(s.gaitPhase);
      const dB = Math.sin(s.gaitPhase + Math.PI);
      const phases = [dA, dB, Math.sin(s.gaitPhase + Math.PI + walkLag), Math.sin(s.gaitPhase + walkLag)];

      rig.torsoMesh.rotation.x = Math.sin(s.gaitPhase * 2) * (0.02 + trait(26) * 0.016) * movingAmount;

      rig.legs.forEach((leg, i) => {
        const ph = phases[i];
        leg.upperPivot.rotation.x = leg.upperRestX + ph * amp;
        const lift = Math.max(0, Math.cos(s.gaitPhase + (i === 0 || i === 3 ? 0 : Math.PI)));
        leg.lowerPivot.rotation.x = leg.lowerRestX + (leg.isFront ? 0.50 : -0.32) * lift * movingAmount;
      });

      if (s.prevSinFront <= 0 && dA > 0 && input.onPawStep) input.onPawStep(true);
      if (s.prevSinBack <= 0 && dB > 0 && input.onPawStep) input.onPawStep(false);
      s.prevSinFront = dA;
      s.prevSinBack = dB;
    }
  } else {
    // Graceful alert feline stand
    rig.torsoMesh.position.y = THREE.MathUtils.damp(rig.torsoMesh.position.y, torsoBaseY, 10, delta);
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(rig.torsoMesh.rotation.x, 0, 8, delta);
    for (const leg of rig.legs) {
      leg.upperPivot.rotation.x = THREE.MathUtils.damp(leg.upperPivot.rotation.x, leg.upperRestX, 9, delta);
      leg.lowerPivot.rotation.x = THREE.MathUtils.damp(leg.lowerPivot.rotation.x, leg.lowerRestX, 9, delta);
    }
  }

  // --- 6. Graceful Neck, Expressive Meow Lift & Alert Head Micro-Animation ---
  const meowLift = isNormalMeow ? meowEnv * 0.34 : s.meowMouthTimer > 0 ? meowEnv * 0.16 : 0;
  const meowHeadTilt = isNormalMeow ? Math.sin(meowT * Math.PI * 2) * 0.09 * meowEnv : 0;
  const meowBodyChestLift = isNormalMeow ? meowEnv * 0.055 : 0;
  const biteDip = input.isBiting ? 0.56 : 0;
  const runNeckLean = isRunning ? 0.24 : 0;
  if (isNormalMeow && isGrounded && movingAmount < 0.08 && !isRagdoll && !emote) {
    rig.torsoMesh.position.y = THREE.MathUtils.damp(
      rig.torsoMesh.position.y,
      torsoBaseY + meowBodyChestLift,
      14,
      delta,
    );
    rig.torsoMesh.rotation.x = THREE.MathUtils.damp(
      rig.torsoMesh.rotation.x,
      -0.11 * meowEnv,
      12,
      delta,
    );
  }
  rig.neckPivot.rotation.x = THREE.MathUtils.damp(
    rig.neckPivot.rotation.x,
    neckRestX + runNeckLean - meowLift + biteDip + Math.sin(elapsed * a.breathingRate) * 0.022,
    12,
    delta,
  );
  rig.headPivot.rotation.x = THREE.MathUtils.damp(
    rig.headPivot.rotation.x,
    headRestX - runNeckLean * 0.72 - (isNormalMeow ? meowEnv * 0.24 : 0) + biteDip * 0.45,
    12,
    delta,
  );
  rig.headPivot.rotation.z = THREE.MathUtils.damp(
    rig.headPivot.rotation.z,
    a.headTiltHabit + meowHeadTilt + Math.sin(elapsed * (hasUniqueStyle ? 0.55 : 0.42) + a.tailPhaseOffset) * (hasUniqueStyle ? 0.04 : 0.032),
    8,
    delta,
  );
  rig.headPivot.rotation.y = THREE.MathUtils.damp(
    rig.headPivot.rotation.y,
    emote === 'purr'
      ? Math.sin(elapsed * 5) * 0.18
      : Math.sin(elapsed * (hasUniqueStyle ? 0.42 : 0.31) + a.tailPhaseOffset * 1.3) * (hasUniqueStyle ? 0.085 : 0.105),
    hasUniqueStyle ? 4 : 3.2,
    delta,
  );

  // --- 7. Long Flowing 4-Segment Ringed S-Wave Tail (Unique poise & wave per cat) ---
  if (isGrounded) {
    const tFreq = a.tailSwaySpeed * (isRunning ? 1.50 : isNormalMeow ? 1.42 : 1.0);
    const tAmp = a.tailSwayAmp * (emote === 'purr' ? 1.38 : isNormalMeow ? 1.24 : isRunning ? 0.64 : 0.94);
    const w1 = Math.sin(elapsed * tFreq + a.tailPhaseOffset);
    const w2 = Math.sin(elapsed * tFreq - tailWaveLag + a.tailPhaseOffset);
    const w3 = Math.sin(elapsed * tFreq - tailWaveLag * 2.0 + a.tailPhaseOffset);
    const w4 = Math.sin(elapsed * tFreq - tailWaveLag * 3.0 + a.tailPhaseOffset);

    const baseLift =
      (isRunning ? s.tailRestLift - 0.34 : s.tailRestLift) +
      tailCarriageShift -
      (isNormalMeow ? meowEnv * 0.38 : 0);
    const runCurl = isRunning ? tailCurlRunBias : 0;
    rig.tailSegments[0].rotation.set(
      THREE.MathUtils.damp(rig.tailSegments[0].rotation.x, baseLift, 8, delta),
      w1 * tAmp,
      w1 * tAmp * 0.42,
    );
    rig.tailSegments[1].rotation.set(
      THREE.MathUtils.damp(rig.tailSegments[1].rotation.x, a.tailCurl * 0.34 - 0.08 + s.tailBaseCurlX * 0.6 + runCurl * 0.5, 6, delta),
      w2 * tAmp * 0.85,
      w2 * tAmp * 0.34,
    );
    rig.tailSegments[2].rotation.set(
      THREE.MathUtils.damp(rig.tailSegments[2].rotation.x, a.tailCurl * 0.48 + 0.10 + s.tailBaseCurlX * 0.8 + runCurl * 0.8, 6, delta),
      w3 * tAmp * 0.92,
      w3 * tAmp * 0.28,
    );
    rig.tailSegments[3].rotation.set(
      THREE.MathUtils.damp(rig.tailSegments[3].rotation.x, a.tailCurl * 0.54 + 0.14 + s.tailBaseCurlX + runCurl, 6, delta),
      w4 * tAmp * 0.98,
      w4 * tAmp * 0.22,
    );
  }
}

export function disposeCatRig(rig: CatRig): void {
  rig.texturesToDispose.forEach((t) => t.dispose());
  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    } else if ((obj as THREE.Sprite).isSprite) {
      const spr = obj as THREE.Sprite;
      if (spr.material.map) spr.material.map.dispose();
      spr.material.dispose();
    }
  });
}
