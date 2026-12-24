import * as THREE from 'three';
import type {
  PlanetSeesawData,
  PlanetSlideTowerData,
  PlanetSwingData,
} from '../shared/planetMath';
import type { PlaygroundPBRSet } from './textures';

export interface PlaygroundMaterials {
  goldMat: THREE.MeshPhysicalMaterial;
  burgundyMat: THREE.MeshPhysicalMaterial;
  darkPinkMetalMat: THREE.MeshPhysicalMaterial;
  ropeMat: THREE.MeshStandardMaterial;
  spottedSlideMat: THREE.MeshPhysicalMaterial;
  straightSlideMat: THREE.MeshPhysicalMaterial;
  deckMat: THREE.MeshStandardMaterial;
  railMetalMat: THREE.MeshPhysicalMaterial;
  rubberMat: THREE.MeshStandardMaterial;
  swingSeatMats: THREE.MeshPhysicalMaterial[]; // 9 unique colors (NO black, NO white, NO repeats)
}

export function createPlaygroundMaterials(sets: {
  gold: PlaygroundPBRSet;
  burgundy: PlaygroundPBRSet;
  darkPink: PlaygroundPBRSet;
  rope: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  spottedSlide: PlaygroundPBRSet;
  deck: PlaygroundPBRSet;
}): PlaygroundMaterials {
  // 9 strictly distinct vivid playground colors (NO black, NO white, NO repeats)
  const uniqueColors = [
    '#c84b4b', // Nivel 1 - Rojo coral
    '#3569b8', // Nivel 1 - Azul cobalto
    '#d4a02c', // Nivel 1 - Amarillo mostaza
    '#2d8a61', // Nivel 2 - Verde esmeralda
    '#7c4ca8', // Nivel 2 - Púrpura amatista
    '#d16a32', // Nivel 2 - Naranja terracota
    '#268c94', // Nivel 3 - Turquesa profundo
    '#b53b7a', // Nivel 3 - Magenta frambuesa
    '#7c9436', // Nivel 3 - Oliva dorado
  ];

  const swingSeatMats = uniqueColors.map(
    (hex) =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness: 0.30,
        metalness: 0.10,
        clearcoat: 0.72,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.15,
      }),
  );

  return {
    goldMat: new THREE.MeshPhysicalMaterial({
      map: sets.gold.map,
      bumpMap: sets.gold.bumpMap,
      bumpScale: 0.025,
      roughnessMap: sets.gold.roughnessMap,
      roughness: 0.20,
      metalness: 0.92,
      clearcoat: 0.62,
      clearcoatRoughness: 0.14,
      anisotropy: 0.78,
      envMapIntensity: 1.45,
    }),
    burgundyMat: new THREE.MeshPhysicalMaterial({
      map: sets.burgundy.map,
      bumpMap: sets.burgundy.bumpMap,
      bumpScale: 0.032,
      roughnessMap: sets.burgundy.roughnessMap,
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.78,
      clearcoatRoughness: 0.13,
      envMapIntensity: 1.25,
    }),
    darkPinkMetalMat: new THREE.MeshPhysicalMaterial({
      map: sets.darkPink.map,
      bumpMap: sets.darkPink.bumpMap,
      bumpScale: 0.02,
      roughnessMap: sets.darkPink.roughnessMap,
      roughness: 0.16,
      metalness: 0.86,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      anisotropy: 0.8,
      envMapIntensity: 1.5,
    }),
    ropeMat: new THREE.MeshStandardMaterial({
      map: sets.rope.map,
      bumpMap: sets.rope.bumpMap,
      bumpScale: 0.05,
      roughness: 0.92,
      metalness: 0.02,
    }),
    spottedSlideMat: new THREE.MeshPhysicalMaterial({
      map: sets.spottedSlide.map,
      bumpMap: sets.spottedSlide.bumpMap,
      bumpScale: 0.02,
      roughnessMap: sets.spottedSlide.roughnessMap,
      roughness: 0.15,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    }),
    straightSlideMat: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#2888a6'),
      roughness: 0.14,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    }),
    deckMat: new THREE.MeshStandardMaterial({
      map: sets.deck.map,
      bumpMap: sets.deck.bumpMap,
      bumpScale: 0.048,
      roughnessMap: sets.deck.roughnessMap,
      roughness: 0.72,
      metalness: 0.06,
    }),
    railMetalMat: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#9a6443'),
      roughness: 0.24,
      metalness: 0.82,
      clearcoat: 0.55,
      envMapIntensity: 1.3,
    }),
    rubberMat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3e2329'),
      roughness: 0.88,
      metalness: 0.04,
    }),
    swingSeatMats,
  };
}

// =========================================================================
// 1. GOLD & BURGUNDY 3-SEAT-PER-END SEESAW
// =========================================================================
export interface SeesawBuildResult {
  group: THREE.Group;
  beamPivot: THREE.Group;
  seatAnchorsA: THREE.Object3D[]; // 3 seats on +X side
  seatAnchorsB: THREE.Object3D[]; // 3 seats on -X side
}

export function buildSeesawModel(
  data: PlanetSeesawData,
  mats: PlaygroundMaterials,
): SeesawBuildResult {
  const group = new THREE.Group();
  const halfLen = data.beamHalfLength; // 6.2
  const pivotH = data.pivotHeight;     // 2.15

  // 1. Heavy anchored gold & burgundy base plinth
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 2.05, 0.28, 24),
    mats.goldMat,
  );
  basePlate.position.y = 0.08;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  group.add(basePlate);

  // Two sculpted burgundy A-frame pedestal cheeks with gold trim
  for (const sideZ of [-0.62, 0.62]) {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.32, pivotH + 0.35, 0.22), mats.goldMat);
    legA.position.set(-0.42, pivotH * 0.5, sideZ);
    legA.rotation.z = -0.22;
    legA.castShadow = true;
    group.add(legA);

    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.32, pivotH + 0.35, 0.22), mats.goldMat);
    legB.position.set(0.42, pivotH * 0.5, sideZ);
    legB.rotation.z = 0.22;
    legB.castShadow = true;
    group.add(legB);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16), mats.burgundyMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, pivotH, sideZ);
    cap.castShadow = true;
    group.add(cap);
  }

  // Central steel/gold pivot axle
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.8, 16), mats.goldMat);
  axle.rotation.x = Math.PI / 2;
  axle.position.y = pivotH;
  axle.castShadow = true;
  group.add(axle);

  // Shock-absorbing rubber ground bumpers under both ends
  for (const sx of [-1, 1]) {
    const bumperBase = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.38, 14), mats.goldMat);
    bumperBase.position.set(sx * (halfLen - 0.65), 0.15, 0);
    bumperBase.receiveShadow = true;
    group.add(bumperBase);

    const bumperPad = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.24, 14), mats.rubberMat);
    bumperPad.position.set(sx * (halfLen - 0.65), 0.42, 0);
    group.add(bumperPad);
  }

  // 2. Pivoting burgundy beam + brushed gold side rails + 3 contoured seats per side!
  const beamPivot = new THREE.Group();
  beamPivot.position.set(0, pivotH, 0);
  group.add(beamPivot);

  const plankGeo = new THREE.BoxGeometry(halfLen * 2, 0.36, 1.12);
  const plank = new THREE.Mesh(plankGeo, mats.burgundyMat);
  plank.castShadow = true;
  plank.receiveShadow = true;
  beamPivot.add(plank);

  // Brushed gold side trim rails & end caps
  for (const sz of [-0.58, 0.58]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(halfLen * 2 + 0.08, 0.18, 0.10), mats.goldMat);
    rail.position.set(0, 0.06, sz);
    rail.castShadow = true;
    beamPivot.add(rail);
  }
  for (const sx of [-1, 1]) {
    const endCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 1.24), mats.goldMat);
    endCap.position.set(sx * (halfLen + 0.05), 0, 0);
    endCap.castShadow = true;
    beamPivot.add(endCap);
  }

  // Decorative gold central saddle bracket
  const centerWrap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 1.28), mats.goldMat);
  centerWrap.castShadow = true;
  beamPivot.add(centerWrap);

  const seatAnchorsA: THREE.Object3D[] = [];
  const seatAnchorsB: THREE.Object3D[] = [];
  const seatOffsets = [2.45, 3.95, 5.45];

  const buildSeatAt = (xPos: number, faceDir: number): THREE.Object3D => {
    const seatGroup = new THREE.Group();
    seatGroup.position.set(xPos, 0.20, 0);

    // Sculpted gold rim pan
    const pan = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 1.22), mats.goldMat);
    pan.castShadow = true;
    pan.receiveShadow = true;
    seatGroup.add(pan);

    // Plush burgundy seat pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 1.06), mats.burgundyMat);
    pad.position.y = 0.09;
    pad.receiveShadow = true;
    seatGroup.add(pad);

    // Gold grab bar arching toward the center so cats look securely seated
    const barX = -faceDir * 0.46;
    const barPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.56, 8), mats.goldMat);
    barPostL.position.set(barX, 0.34, -0.34);
    barPostL.castShadow = true;
    seatGroup.add(barPostL);
    const barPostR = barPostL.clone();
    barPostR.position.z = 0.34;
    seatGroup.add(barPostR);
    const barTop = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.72, 10), mats.goldMat);
    barTop.rotation.x = Math.PI / 2;
    barTop.position.set(barX, 0.62, 0);
    barTop.castShadow = true;
    seatGroup.add(barTop);

    // Subtle backrest lip on outer edge
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 1.06), mats.goldMat);
    back.position.set(faceDir * 0.44, 0.20, 0);
    seatGroup.add(back);

    // Cat sitting anchor (slightly above cushion facing inward toward center)
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0.16, 0);
    anchor.rotation.y = faceDir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    seatGroup.add(anchor);

    beamPivot.add(seatGroup);
    return anchor;
  };

  for (const dist of seatOffsets) {
    seatAnchorsA.push(buildSeatAt(dist, 1));
    seatAnchorsB.push(buildSeatAt(-dist, -1));
  }

  return { group, beamPivot, seatAnchorsA, seatAnchorsB };
}

// =========================================================================
// 2. TOWERING 3-TIER DARK-PINK METALLIC SWINGS (~11 CATS TALL!)
// =========================================================================
export interface SwingBuildResult {
  group: THREE.Group;
  pivots: THREE.Group[];       // length 9 (level 0: 0..2, level 1: 3..5, level 2: 6..8)
  seatAnchors: THREE.Object3D[]; // length 9
}

export function buildTripleSwingModel(
  data: PlanetSwingData,
  mats: PlaygroundMaterials,
): SwingBuildResult {
  const group = new THREE.Group();
  const halfW = data.width * 0.5; // 5.7
  const topH = data.levelHeights[2] + 0.55; // ~18.75 (≈11 cats tall!)

  // 1. Two tall dark-pink metallic vertical tubes reflecting Sunlight & Moonlight
  for (const sx of [-1, 1]) {
    const px = sx * halfW;

    // Main vertical glossy tube
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, topH + 0.8, 20),
      mats.darkPinkMetalMat,
    );
    tube.position.set(px, topH * 0.5 - 0.3, 0);
    tube.castShadow = true;
    tube.receiveShadow = true;
    group.add(tube);

    // Decorative dome top finial
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), mats.darkPinkMetalMat);
    finial.position.set(px, topH + 0.14, 0);
    finial.castShadow = true;
    group.add(finial);

    // Heavy circular bolted flange base seated firmly on the ground
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.92, 0.36, 16), mats.darkPinkMetalMat);
    flange.position.set(px, 0.08, 0);
    flange.castShadow = true;
    flange.receiveShadow = true;
    group.add(flange);

    // Diagonal stabilizing ground struts forward & back so the tall frame looks rock-solid
    for (const sz of [-1, 1]) {
      const strutLen = 9.4;
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, strutLen, 12),
        mats.darkPinkMetalMat,
      );
      strut.position.set(px, 3.85, sz * 2.15);
      strut.rotation.x = -sz * 0.50;
      strut.castShadow = true;
      group.add(strut);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.24, 12), mats.darkPinkMetalMat);
      foot.position.set(px, 0.04, sz * 4.35);
      foot.receiveShadow = true;
      group.add(foot);
    }
  }

  // 2. Three perfectly horizontal crossbars at levelHeights[0..2], each with 3 uniquely colored swings!
  const pivots: THREE.Group[] = [];
  const seatAnchors: THREE.Object3D[] = [];
  const swingXOffsets = [-3.25, 0, 3.25];
  const ropeLen = 4.65;

  data.levelHeights.forEach((barY, lvlIdx) => {
    // Horizontal dark-pink crossbar
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.20, 0.20, data.width + 0.35, 18),
      mats.darkPinkMetalMat,
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, barY, 0);
    bar.castShadow = true;
    bar.receiveShadow = true;
    group.add(bar);

    // Bolted collar clamps on both main tubes
    for (const sx of [-1, 1]) {
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.56, 16),
        mats.goldMat,
      );
      collar.position.set(sx * halfW, barY, 0);
      group.add(collar);
    }

    // 3 Swings hanging cleanly from this horizontal bar
    swingXOffsets.forEach((ox, slotIdx) => {
      const globalIdx = lvlIdx * 3 + slotIdx;
      const seatMat = mats.swingSeatMats[globalIdx];

      const pivot = new THREE.Group();
      pivot.position.set(ox, barY, 0);
      group.add(pivot);

      // Metallic pivot shackles around crossbar
      for (const rx of [-0.62, 0.62]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 8, 16), mats.goldMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(rx, 0, 0);
        pivot.add(ring);

        // Realistic braided twisted rope
        const rope = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.052, ropeLen, 10),
          mats.ropeMat,
        );
        rope.position.set(rx, -ropeLen * 0.5, 0);
        rope.castShadow = true;
        pivot.add(rope);

        // Seat side rope clamp
        const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 10), mats.goldMat);
        clamp.position.set(rx, -ropeLen + 0.06, 0);
        pivot.add(clamp);
      }

      // Contoured uniquely colored seat board (NO black, NO white, NO repeats!)
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.72), seatMat);
      seat.position.set(0, -ropeLen, 0);
      seat.castShadow = true;
      seat.receiveShadow = true;
      pivot.add(seat);

      // Subtle side lip rails on seat matching color + gold trim underneath
      const underBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 0.42), mats.goldMat);
      underBar.position.set(0, -ropeLen - 0.09, 0);
      pivot.add(underBar);

      const anchor = new THREE.Object3D();
      anchor.position.set(0, -ropeLen + 0.08, 0);
      pivot.add(anchor);

      pivots.push(pivot);
      seatAnchors.push(anchor);
    });
  });

  return { group, pivots, seatAnchors };
}

// =========================================================================
// 3. MONUMENTAL DUAL-SLIDE TOWER (~15 CATS TALL!)
//    Real 3-flight switchback staircase + rock-solid top deck +
//    Curved burgundy/pink-spot slide + Straight slide (same gravity speed!)
// =========================================================================
export interface SlideFlightRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  zStart: number;
  yStart: number;
  zEnd: number;
  yEnd: number;
}

export interface SlidePlatformRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface SlidePathData {
  kind: 'curved' | 'straight';
  curve: THREE.CatmullRomCurve3;
  length: number;
  entryLocal: THREE.Vector3;
}

export interface SlideRailingSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  y1Min: number;
  y1Max: number;
  y2Min: number;
  y2Max: number;
  isSlideGate?: boolean;
}

export interface SlideTowerBuildResult {
  group: THREE.Group;
  flights: SlideFlightRect[];
  platforms: SlidePlatformRect[];
  railings: SlideRailingSegment[];
  slides: [SlidePathData, SlidePathData];
}

/**
 * Generates a realistic U-channel trough BufferGeometry extruded cleanly along a CatmullRomCurve3.
 */
function buildSlideTroughGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  halfWidth: number,
  wallHeight: number,
  thickness: number,
): THREE.BufferGeometry {
  // Cross-section profile points in local (right, up) plane — inner trough + thick outer lip!
  const profile: Array<[number, number]> = [
    [-halfWidth - thickness, wallHeight],
    [-halfWidth - thickness, -thickness * 0.6],
    [-halfWidth * 0.6, -thickness],
    [halfWidth * 0.6, -thickness],
    [halfWidth + thickness, -thickness * 0.6],
    [halfWidth + thickness, wallHeight],
    [halfWidth, wallHeight],
    [halfWidth * 0.92, wallHeight * 0.3],
    [halfWidth * 0.55, 0],
    [-halfWidth * 0.55, 0],
    [-halfWidth * 0.92, wallHeight * 0.3],
    [-halfWidth, wallHeight],
  ];

  const pCount = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const worldUp = new THREE.Vector3(0, 1, 0);
  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tangent).normalize();

    right.crossVectors(worldUp, tangent);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    up.crossVectors(tangent, right).normalize();

    for (let j = 0; j < pCount; j++) {
      const [rx, uy] = profile[j];
      v.copy(pt).addScaledVector(right, rx).addScaledVector(up, uy);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / (pCount - 1), t * 6.0);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < pCount; j++) {
      const jNext = (j + 1) % pCount;
      const a = i * pCount + j;
      const b = i * pCount + jNext;
      const c = (i + 1) * pCount + jNext;
      const d = (i + 1) * pCount + j;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildDualSlideTowerModel(
  data: PlanetSlideTowerData,
  mats: PlaygroundMaterials,
  sampleLocalGroundY?: (lx: number, lz: number) => number,
): SlideTowerBuildResult {
  const group = new THREE.Group();
  const H = data.platformHeight; // 24.8 (~15 cats tall!)
  const halfP = data.platformSize * 0.5; // 4.6
  const deckThick = 0.58;
  const getGroundY = (lx: number, lz: number) => (sampleLocalGroundY ? sampleLocalGroundY(lx, lz) : 0);

  // 1. Heavy 4-corner main tower columns + cross braces grounded cleanly on real terrain
  const legOffsets: Array<[number, number]> = [
    [-halfP + 0.35, -halfP + 0.35],
    [halfP - 0.35, -halfP + 0.35],
    [-halfP + 0.35, halfP - 0.35],
    [halfP - 0.35, halfP - 0.35],
  ];
  for (const [lx, lz] of legOffsets) {
    const gy = getGroundY(lx, lz);
    const colH = Math.max(2, H - gy);
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, colH, 16),
      mats.darkPinkMetalMat,
    );
    col.position.set(lx, gy + colH * 0.5, lz);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);

    const footing = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.90, 0.40, 16), mats.goldMat);
    footing.position.set(lx, gy + 0.14, lz);
    footing.receiveShadow = true;
    group.add(footing);
  }

  // Horizontal structural ring beams at intermediate heights
  for (const bh of [8.3, 16.6]) {
    for (const sz of [-halfP + 0.35, halfP - 0.35]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(data.platformSize - 0.6, 0.28, 0.28), mats.goldMat);
      beam.position.set(0, bh - 0.2, sz);
      beam.castShadow = true;
      group.add(beam);
    }
    for (const sx of [-halfP + 0.35, halfP - 0.35]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, data.platformSize - 0.6), mats.goldMat);
      beam.position.set(sx, bh - 0.2, 0);
      beam.castShadow = true;
      group.add(beam);
    }
  }

  // 2. Rock-solid top platform deck (y = H) with tall guardrails & slide entry arches
  const topDeck = new THREE.Mesh(
    new THREE.BoxGeometry(data.platformSize, deckThick, data.platformSize),
    mats.deckMat,
  );
  topDeck.position.set(0, H - deckThick * 0.5, 0);
  topDeck.castShadow = true;
  topDeck.receiveShadow = true;
  group.add(topDeck);

  // Decorative burgundy/gold fascia trim around the top platform
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(data.platformSize + 0.24, 0.42, data.platformSize + 0.24),
    mats.burgundyMat,
  );
  fascia.position.set(0, H - deckThick - 0.08, 0);
  group.add(fascia);

  const railings: SlideRailingSegment[] = [];

  const addRailingSegment = (x1: number, z1: number, x2: number, z2: number, yBase: number, railH = 1.65) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return;
    const ang = Math.atan2(dx, dz);
    const seg = new THREE.Group();
    seg.position.set((x1 + x2) * 0.5, yBase, (z1 + z2) * 0.5);
    seg.rotation.y = ang;

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, len), mats.goldMat);
    topRail.position.y = railH;
    topRail.castShadow = true;
    seg.add(topRail);

    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, len), mats.railMetalMat);
    midRail.position.y = railH * 0.52;
    seg.add(midRail);

    const postCount = Math.max(2, Math.round(len / 2.2) + 1);
    for (let i = 0; i < postCount; i++) {
      const pz = -len * 0.5 + (i / (postCount - 1)) * len;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, railH, 0.14), mats.goldMat);
      post.position.set(0, railH * 0.5, pz);
      post.castShadow = true;
      seg.add(post);
    }
    group.add(seg);

    // Every visible railing is physically solid & impassable (tall envelope prevents jumping over!)
    railings.push({
      x1,
      z1,
      x2,
      z2,
      y1Min: yBase - 0.35,
      y1Max: yBase + railH + 2.15,
      y2Min: yBase - 0.35,
      y2Max: yBase + railH + 2.15,
    });
  };

  // Top deck railings (exact match to Flight 3 rails [-1.18, +1.18] and front slide entryways!)
  addRailingSegment(-halfP, -halfP, -halfP, halfP, H); // Left side
  addRailingSegment(halfP, -halfP, halfP, halfP, H);   // Right side
  addRailingSegment(-halfP, -halfP, -1.18, -halfP, H); // Back left (meets Flight 3 left rail)
  addRailingSegment(1.18, -halfP, halfP, -halfP, H);   // Back right (meets Flight 3 right rail)
  addRailingSegment(-halfP, halfP, -3.35, halfP, H);   // Front far left
  addRailingSegment(-0.95, halfP, 0.95, halfP, H);     // Front center divider
  addRailingSegment(3.35, halfP, halfP, halfP, H);     // Front far right

  // Physical safety barriers across both slide entryways so cats cannot walk off (button "Deslizar" launches smoothly)
  railings.push(
    {
      x1: -3.35,
      z1: halfP,
      x2: -0.95,
      z2: halfP,
      y1Min: H - 0.35,
      y1Max: H + 3.8,
      y2Min: H - 0.35,
      y2Max: H + 3.8,
      isSlideGate: true,
    },
    {
      x1: 0.95,
      z1: halfP,
      x2: 3.35,
      z2: halfP,
      y1Min: H - 0.35,
      y1Max: H + 3.8,
      y2Min: H - 0.35,
      y2Max: H + 3.8,
      isSlideGate: true,
    },
  );

  // Canopy shade roof accents over the 2 slide entryways so they read unmistakably from afar
  for (const sx of [-2.15, 2.15]) {
    for (const px of [-1.05, 1.05]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 3.2, 10), mats.goldMat);
      post.position.set(sx + px, H + 1.6, halfP - 0.12);
      post.castShadow = true;
      group.add(post);
    }
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 0.28, 0.42),
      sx < 0 ? mats.burgundyMat : mats.straightSlideMat,
    );
    lintel.position.set(sx, H + 3.2, halfP - 0.12);
    lintel.castShadow = true;
    group.add(lintel);
  }

  // 3. Realistic 3-Flight Switchback Staircase (SOLID plank steps + risers + landings + railings!)
  const y1 = 8.3;
  const y2 = 16.6;
  const flights: SlideFlightRect[] = [];
  const platforms: SlidePlatformRect[] = [];

  // Top deck collision rect
  platforms.push({ minX: -halfP, maxX: halfP, minZ: -halfP, maxZ: halfP, y: H });

  const buildStairFlight = (
    centerX: number,
    width: number,
    zStart: number,
    yStart: number,
    zEnd: number,
    yEnd: number,
    steps: number,
  ) => {
    const dz = zEnd - zStart;
    const dy = yEnd - yStart;
    const treadDepth = Math.abs(dz) / steps;
    const riserH = dy / steps;
    const runDir = Math.sign(dz) || 1;
    const flightLen = Math.hypot(dz, dy);
    const slopeAng = Math.atan2(dy, dz); // used for sloped stringer beams

    // Individual realistic step treads + risers
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sz = zStart + dz * t;
      const sy = yStart + dy * ((i + 1) / steps);

      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.18, treadDepth + 0.12),
        mats.deckMat,
      );
      tread.position.set(centerX, sy - 0.09, sz);
      tread.castShadow = true;
      tread.receiveShadow = true;
      group.add(tread);

      const riser = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.06, riserH + 0.02, 0.10),
        mats.burgundyMat,
      );
      riser.position.set(centerX, sy - riserH * 0.5, sz - runDir * (treadDepth * 0.45));
      group.add(riser);
    }

    // Sloped steel stringers & dual solid safety handrails along both edges of the stairs
    for (const side of [-1, 1]) {
      const sx = centerX + side * (width * 0.5 + 0.08);
      const midZ = (zStart + zEnd) * 0.5;
      const midY = (yStart + yEnd) * 0.5;

      const stringer = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.34, flightLen),
        mats.railMetalMat,
      );
      stringer.position.set(sx, midY - 0.08, midZ);
      stringer.rotation.x = -Math.atan2(dy, Math.abs(dz)) * runDir;
      stringer.castShadow = true;
      group.add(stringer);

      // Sloped top handrail
      const handrail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, flightLen, 10),
        mats.goldMat,
      );
      handrail.rotation.x = Math.PI * 0.5 - Math.atan2(dy, Math.abs(dz)) * runDir;
      handrail.position.set(sx, midY + 1.38, midZ);
      handrail.castShadow = true;
      group.add(handrail);

      // Vertical balusters connecting stringer to handrail
      for (let b = 0; b <= 5; b++) {
        const bt = b / 5;
        const bz = zStart + dz * bt;
        const by = yStart + dy * bt;
        const bal = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.44, 0.10), mats.goldMat);
        bal.position.set(sx, by + 0.72, bz);
        group.add(bal);
      }

      // Tall solid sloped handrail collider so cats can NEVER pass through or jump over stair railings!
      railings.push({
        x1: sx,
        z1: zStart,
        x2: sx,
        z2: zEnd,
        y1Min: yStart - 0.35,
        y1Max: yStart + 3.8,
        y2Min: yEnd - 0.35,
        y2Max: yEnd + 3.8,
      });
      void slopeAng;
    }

    flights.push({
      minX: centerX - width * 0.52,
      maxX: centerX + width * 0.52,
      minZ: Math.min(zStart, zEnd),
      maxZ: Math.max(zStart, zEnd),
      zStart,
      yStart,
      zEnd,
      yEnd,
    });
  };

  const buildLanding = (minX: number, maxX: number, minZ: number, maxZ: number, y: number) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), mats.deckMat);
    slab.position.set(cx, y - 0.21, cz);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    // Corner support legs resting flush on the real terrain surface
    for (const px of [minX + 0.3, maxX - 0.3]) {
      for (const pz of [minZ + 0.3, maxZ - 0.3]) {
        const gy = getGroundY(px, pz);
        const legH = Math.max(1.5, y - gy);
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.20, 0.24, legH, 12),
          mats.darkPinkMetalMat,
        );
        leg.position.set(px, gy + legH * 0.5, pz);
        leg.castShadow = true;
        group.add(leg);
      }
    }
    platforms.push({ minX, maxX, minZ, maxZ, y });
  };

  // Sample exact real terrain surface height right at the foot of Flight 1 (centerX = -2.75) so stairs start FLUSH on ground!
  const flight1BaseY = Math.max(
    getGroundY(-3.85, -17.2),
    getGroundY(-2.75, -17.2),
    getGroundY(-1.65, -17.2),
  );
  // Subtle flush landing pad right beneath the first step edge so it blends cleanly onto terrain
  const startPad = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.24, 1.05),
    mats.deckMat,
  );
  startPad.position.set(-2.75, flight1BaseY - 0.11, -17.55);
  startPad.receiveShadow = true;
  group.add(startPad);

  // Clean non-overlapping 3-flight spacing:
  // Flight 1: x=-2.75, w=2.2 (rails at -3.93 and -1.57)
  // Flight 3: x= 0.00, w=2.2 (rails at -1.18 and +1.18)
  // Flight 2: x=+2.75, w=2.2 (rails at +1.57 and +3.93)

  // Flight 1: Ground flush (z=-17.2, y=flight1BaseY) -> Landing 1 (z=-6.2, y=8.3)
  buildStairFlight(-2.75, 2.2, -17.2, flight1BaseY, -6.2, y1, 18);

  // Landing 1 (solid deck connecting Flight 1 -> Flight 2, zero gaps!)
  buildLanding(-4.3, 4.3, -6.2, -3.0, y1);
  addRailingSegment(-4.3, -3.0, 4.3, -3.0, y1);     // Front edge
  addRailingSegment(-4.3, -6.2, -4.3, -3.0, y1);    // Left edge
  addRailingSegment(4.3, -6.2, 4.3, -3.0, y1);      // Right edge
  addRailingSegment(-4.3, -6.2, -3.93, -6.2, y1);   // Back left cap
  addRailingSegment(-1.57, -6.2, 1.57, -6.2, y1);   // Solid center divider between Flight 1 & Flight 2!
  addRailingSegment(3.93, -6.2, 4.3, -6.2, y1);     // Back right cap

  // Flight 2: Landing 1 (z=-6.2, y=8.3) -> Landing 2 (z=-17.2, y=16.6)
  buildStairFlight(2.75, 2.2, -6.2, y1, -17.2, y2, 18);

  // Landing 2 (rear turnaround deck connecting Flight 2 -> Flight 3, every open edge walled!)
  buildLanding(-4.3, 4.3, -20.4, -17.2, y2);
  addRailingSegment(-4.3, -20.4, 4.3, -20.4, y2);   // Back edge
  addRailingSegment(-4.3, -20.4, -4.3, -17.2, y2);  // Left edge
  addRailingSegment(4.3, -20.4, 4.3, -17.2, y2);    // Right edge
  addRailingSegment(-4.3, -17.2, -1.18, -17.2, y2); // Front left rail closing edge above Flight 1!
  addRailingSegment(1.18, -17.2, 1.57, -17.2, y2);  // Solid divider between Flight 3 & Flight 2!
  addRailingSegment(3.93, -17.2, 4.3, -17.2, y2);   // Front right cap

  // Flight 3: Landing 2 (z=-17.2, y=16.6) -> Top Platform (z=-4.6, y=24.8)
  buildStairFlight(0.0, 2.2, -17.2, y2, -4.6, H, 19);

  // 4. TWO GIANT SLIDES descending all the way from y = 24.8 to ground y = 0.2!
  // Slide A (Left): Curved S-curve/helical BURGUNDY WITH PINK SPOTS slide!
  const curvedPts = [
    new THREE.Vector3(-2.15, H - 0.12, halfP - 0.15),
    new THREE.Vector3(-2.15, H - 1.2, halfP + 2.8),
    new THREE.Vector3(-5.8, H - 5.2, halfP + 6.4),
    new THREE.Vector3(-11.2, H - 10.6, halfP + 7.2),
    new THREE.Vector3(-12.2, H - 15.6, halfP + 13.4),
    new THREE.Vector3(-6.4, H - 20.2, halfP + 18.6),
    new THREE.Vector3(-4.2, 2.3, halfP + 24.4),
    new THREE.Vector3(-4.2, 0.36, halfP + 28.2),
    new THREE.Vector3(-4.2, 0.28, halfP + 30.8),
  ];
  const curvedCurve = new THREE.CatmullRomCurve3(curvedPts, false, 'catmullrom', 0.5);
  const curvedGeo = buildSlideTroughGeometry(curvedCurve, 72, 1.05, 0.72, 0.24);
  const curvedMesh = new THREE.Mesh(curvedGeo, mats.spottedSlideMat);
  curvedMesh.castShadow = true;
  curvedMesh.receiveShadow = true;
  group.add(curvedMesh);

  // Vertical support legs underneath curved slide anchored flush to terrain
  for (const t of [0.16, 0.34, 0.52, 0.70, 0.86]) {
    const sp = curvedCurve.getPointAt(t);
    const gy = getGroundY(sp.x, sp.z);
    const legH = sp.y - gy;
    if (legH <= 0.6) continue;
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, legH, 12),
      mats.goldMat,
    );
    leg.position.set(sp.x, gy + legH * 0.5, sp.z);
    leg.castShadow = true;
    group.add(leg);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.24, 12), mats.burgundyMat);
    pad.position.set(sp.x, gy + 0.08, sp.z);
    group.add(pad);
  }

  // Slide B (Right): Sleek STRAIGHT slide right next to it, descending to ground with matching physics!
  const straightPts = [
    new THREE.Vector3(2.15, H - 0.12, halfP - 0.15),
    new THREE.Vector3(2.15, H - 2.1, halfP + 3.8),
    new THREE.Vector3(2.15, H - 10.6, halfP + 13.6),
    new THREE.Vector3(2.15, H - 19.2, halfP + 23.4),
    new THREE.Vector3(2.15, 2.2, halfP + 28.4),
    new THREE.Vector3(2.15, 0.36, halfP + 31.8),
    new THREE.Vector3(2.15, 0.28, halfP + 34.4),
  ];
  const straightCurve = new THREE.CatmullRomCurve3(straightPts, false, 'catmullrom', 0.35);
  const straightGeo = buildSlideTroughGeometry(straightCurve, 44, 1.05, 0.72, 0.24);
  const straightMesh = new THREE.Mesh(straightGeo, mats.straightSlideMat);
  straightMesh.castShadow = true;
  straightMesh.receiveShadow = true;
  group.add(straightMesh);

  // Vertical support legs underneath straight slide anchored flush to terrain
  for (const t of [0.18, 0.38, 0.58, 0.78]) {
    const sp = straightCurve.getPointAt(t);
    const gy = getGroundY(sp.x, sp.z);
    const legH = sp.y - gy;
    if (legH <= 0.6) continue;
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, legH, 12),
      mats.goldMat,
    );
    leg.position.set(sp.x, gy + legH * 0.5, sp.z);
    leg.castShadow = true;
    group.add(leg);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.24, 12), mats.straightSlideMat);
    pad.position.set(sp.x, gy + 0.08, sp.z);
    group.add(pad);
  }

  return {
    group,
    flights,
    platforms,
    railings,
    slides: [
      {
        kind: 'curved',
        curve: curvedCurve,
        length: curvedCurve.getLength(),
        entryLocal: new THREE.Vector3(-2.15, H, halfP - 0.7),
      },
      {
        kind: 'straight',
        curve: straightCurve,
        length: straightCurve.getLength(),
        entryLocal: new THREE.Vector3(2.15, H, halfP - 0.7),
      },
    ],
  };
}
