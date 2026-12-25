import * as THREE from 'three';
import type { PlanetHouseData } from '../shared/planetMath';
import type { TerrainTextureSet } from './textures';

/**
 * Shared exact local-space dimensions for every house on Planeta Gatuno.
 * Horizontally 2× larger (28 × 24 m) while preserving the exact same comfortable ceiling height (5.4 m).
 * Visual geometry, physics collision, and interior camera wall checks ALL read these constants.
 */
export const HOUSE_W = 28.0;          // X width [-14.0, +14.0] (2× wider!)
export const HOUSE_D = 24.0;          // Z depth [-12.0, +12.0] (2× deeper!)
export const HOUSE_WALL_T = 0.52;     // Thick solid exterior walls
export const HOUSE_INT_T = 0.44;      // Thick solid interior partition walls
export const HOUSE_FLOOR_Y = 0.28;    // Flat raised floor height above basePos
export const HOUSE_WALL_H = 5.4;      // Same tall interior ceiling height (y: 0.28 -> 5.68)
export const HOUSE_CEIL_Y = HOUSE_FLOOR_Y + HOUSE_WALL_H; // 5.68
export const HOUSE_ROOF_PEAK_Y = HOUSE_CEIL_Y + 3.0;      // 8.68 gentle wide roof ridge
export const HOUSE_DOOR_W = 2.6;      // Spacious doorway for any cat
export const HOUSE_DOOR_H = 3.2;      // Tall doorway (y: 0.28 -> 3.48)
export const HOUSE_WIN_BOTTOM = HOUSE_FLOOR_Y + 0.90;     // 1.18
export const HOUSE_WIN_TOP = HOUSE_FLOOR_Y + HOUSE_DOOR_H;// 3.48 — ends at exact height of the doors!
export const HOUSE_HALF_W = HOUSE_W * 0.5;                // 14.0
export const HOUSE_HALF_D = HOUSE_D * 0.5;                // 12.0
export const HOUSE_INNER_HALF_W = HOUSE_HALF_W - HOUSE_WALL_T; // 13.48
export const HOUSE_INNER_HALF_D = HOUSE_HALF_D - HOUSE_WALL_T; // 11.48

// Front door & interior room door centers in house-local coordinates
export const HOUSE_FRONT_DOOR_X = 0;
export const HOUSE_FRONT_DOOR_Z = HOUSE_HALF_D - HOUSE_WALL_T * 0.5; // +11.74
export const HOUSE_LEFT_DOOR_X = -6.75;
export const HOUSE_RIGHT_DOOR_X = 6.75;
export const HOUSE_PART_Z = 0.0;

// Key hook positioned visibly on the inside wall right beside the front entrance
export const HOUSE_KEY_HOOK_LOCAL = new THREE.Vector3(2.45, HOUSE_FLOOR_Y + 1.42, HOUSE_INNER_HALF_D - 0.14);

export interface HouseWallBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isDoor?: 'front' | 'left' | 'right';
}

export interface BuiltHouseModel {
  group: THREE.Group;
  wallBoxes: HouseWallBox[];          // All solid static wall segments (windows & doorways open for camera)
  windowBlockerBoxes: HouseWallBox[]; // Invisible glass collision boxes so cats can NEVER jump through windows
  frontDoorPivot: THREE.Group;        // Hinged at left edge of front doorway
  leftDoorPivot: THREE.Group;         // Hinged at left edge of back-left room doorway
  rightDoorPivot: THREE.Group;        // Hinged at right edge of back-right room doorway
  latchBoltMesh: THREE.Mesh;          // Physical metallic sliding bolt on INSIDE of front door
  keyHangGroup: THREE.Group;          // Unique hanging key near inside front entrance
  frontDoorBox: HouseWallBox;         // Dynamic door collider active when closed/swinging
  leftDoorBox: HouseWallBox;          // Dynamic left interior door collider
  rightDoorBox: HouseWallBox;         // Dynamic right interior door collider
}

export interface HouseSharedTextures {
  wall: TerrainTextureSet;
  floor: TerrainTextureSet;
  roof: TerrainTextureSet;
  door: TerrainTextureSet;
}

function addBoxMesh(
  parent: THREE.Group,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
  registerInto?: HouseWallBox[],
): THREE.Mesh {
  const sx = Math.max(0.01, maxX - minX);
  const sy = Math.max(0.01, maxY - minY);
  const sz = Math.max(0.01, maxZ - minZ);
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  if (registerInto) {
    registerInto.push({ minX, maxX, minY, maxY, minZ, maxZ });
  }
  return mesh;
}

function addDoorJambCasing(
  parent: THREE.Group,
  centerX: number,
  centerZ: number,
  doorW: number,
  doorH: number,
  wallT: number,
  trimMat: THREE.Material,
  withStrikePlate = false,
  metalMat?: THREE.Material,
): void {
  const jW = 0.16;
  const jD = wallT + 0.14;
  // Left & right full-depth jambs
  addBoxMesh(parent, centerX - doorW * 0.5 - jW, centerX - doorW * 0.5 + 0.02, HOUSE_FLOOR_Y, HOUSE_FLOOR_Y + doorH + 0.02, centerZ - jD * 0.5, centerZ + jD * 0.5, trimMat, true, true);
  addBoxMesh(parent, centerX + doorW * 0.5 - 0.02, centerX + doorW * 0.5 + jW, HOUSE_FLOOR_Y, HOUSE_FLOOR_Y + doorH + 0.02, centerZ - jD * 0.5, centerZ + jD * 0.5, trimMat, true, true);
  // Top lintel header
  addBoxMesh(parent, centerX - doorW * 0.5 - jW - 0.04, centerX + doorW * 0.5 + jW + 0.04, HOUSE_FLOOR_Y + doorH - 0.02, HOUSE_FLOOR_Y + doorH + 0.18, centerZ - jD * 0.5, centerZ + jD * 0.5, trimMat, true, true);
  // Subtle threshold strip flush on floor
  if (metalMat) {
    const sill = addBoxMesh(parent, centerX - doorW * 0.5, centerX + doorW * 0.5, HOUSE_FLOOR_Y - 0.01, HOUSE_FLOOR_Y + 0.03, centerZ - wallT * 0.45, centerZ + wallT * 0.45, metalMat, false, true);
    sill.receiveShadow = true;
  }
  if (withStrikePlate && metalMat) {
    // Metallic strike keeper on the inside right jamb where the sliding latch bolt engages
    addBoxMesh(
      parent,
      centerX + doorW * 0.5 - 0.04,
      centerX + doorW * 0.5 + 0.09,
      HOUSE_FLOOR_Y + 1.38,
      HOUSE_FLOOR_Y + 1.60,
      centerZ - wallT * 0.5 - 0.08,
      centerZ - wallT * 0.5 + 0.03,
      metalMat,
      false,
      true,
    );
  }
}

function addWindowFrame(
  parent: THREE.Group,
  axis: 'z' | 'x',
  coord: number,
  centerAlong: number,
  width: number,
  yMin: number,
  yMax: number,
  thickness: number,
  trimMat: THREE.Material,
  glassMat: THREE.Material,
  windowBlockers: HouseWallBox[],
): void {
  const fT = 0.12;
  const fD = thickness + 0.10;
  const halfW = width * 0.5;
  const h = yMax - yMin;
  const cy = (yMin + yMax) * 0.5;

  if (axis === 'z') {
    addBoxMesh(parent, centerAlong - halfW - 0.08, centerAlong + halfW + 0.08, yMin - 0.10, yMin + 0.04, coord - fD * 0.58, coord + fD * 0.58, trimMat, true, true);
    addBoxMesh(parent, centerAlong - halfW - 0.06, centerAlong + halfW + 0.06, yMax - 0.04, yMax + 0.08, coord - fD * 0.52, coord + fD * 0.52, trimMat, true, true);
    addBoxMesh(parent, centerAlong - halfW - 0.05, centerAlong - halfW + fT * 0.72, yMin, yMax, coord - fD * 0.52, coord + fD * 0.52, trimMat, true, true);
    addBoxMesh(parent, centerAlong + halfW - fT * 0.72, centerAlong + halfW + 0.05, yMin, yMax, coord - fD * 0.52, coord + fD * 0.52, trimMat, true, true);
    addBoxMesh(parent, centerAlong - 0.04, centerAlong + 0.04, yMin, yMax, coord - 0.05, coord + 0.05, trimMat, true, true);
    addBoxMesh(parent, centerAlong - halfW, centerAlong + halfW, cy - 0.04, cy + 0.04, coord - 0.05, coord + 0.05, trimMat, true, true);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.08, h - 0.08), glassMat);
    pane.position.set(centerAlong, cy, coord);
    parent.add(pane);
    windowBlockers.push({
      minX: centerAlong - halfW,
      maxX: centerAlong + halfW,
      minY: yMin,
      maxY: yMax,
      minZ: coord - thickness * 0.5,
      maxZ: coord + thickness * 0.5,
    });
  } else {
    addBoxMesh(parent, coord - fD * 0.58, coord + fD * 0.58, yMin - 0.10, yMin + 0.04, centerAlong - halfW - 0.08, centerAlong + halfW + 0.08, trimMat, true, true);
    addBoxMesh(parent, coord - fD * 0.52, coord + fD * 0.52, yMax - 0.04, yMax + 0.08, centerAlong - halfW - 0.06, centerAlong + halfW + 0.06, trimMat, true, true);
    addBoxMesh(parent, coord - fD * 0.52, coord + fD * 0.52, yMin, yMax, centerAlong - halfW - 0.05, centerAlong - halfW + fT * 0.72, trimMat, true, true);
    addBoxMesh(parent, coord - fD * 0.52, coord + fD * 0.52, yMin, yMax, centerAlong + halfW - fT * 0.72, centerAlong + halfW + 0.05, trimMat, true, true);
    addBoxMesh(parent, coord - 0.05, coord + 0.05, yMin, yMax, centerAlong - 0.04, centerAlong + 0.04, trimMat, true, true);
    addBoxMesh(parent, coord - 0.05, coord + 0.05, cy - 0.04, cy + 0.04, centerAlong - halfW, centerAlong + halfW, trimMat, true, true);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.08, h - 0.08), glassMat);
    pane.position.set(coord, cy, centerAlong);
    pane.rotation.y = Math.PI * 0.5;
    parent.add(pane);
    windowBlockers.push({
      minX: coord - thickness * 0.5,
      maxX: coord + thickness * 0.5,
      minY: yMin,
      maxY: yMax,
      minZ: centerAlong - halfW,
      maxZ: centerAlong + halfW,
    });
  }
}

function buildWallWithOpeningsAlongX(
  parent: THREE.Group,
  wallBoxes: HouseWallBox[],
  zMin: number,
  zMax: number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  openings: Array<{ minX: number; maxX: number; minY: number; maxY: number }>,
  mat: THREE.Material,
): void {
  const sorted = [...openings].sort((a, b) => a.minX - b.minX);
  let curX = xMin;
  for (const op of sorted) {
    if (op.minX > curX + 0.01) {
      addBoxMesh(parent, curX, op.minX, yMin, yMax, zMin, zMax, mat, true, true, wallBoxes);
    }
    if (op.minY > yMin + 0.01) {
      addBoxMesh(parent, op.minX, op.maxX, yMin, op.minY, zMin, zMax, mat, true, true, wallBoxes);
    }
    if (op.maxY < yMax - 0.01) {
      addBoxMesh(parent, op.minX, op.maxX, op.maxY, yMax, zMin, zMax, mat, true, true, wallBoxes);
    }
    curX = op.maxX;
  }
  if (curX < xMax - 0.01) {
    addBoxMesh(parent, curX, xMax, yMin, yMax, zMin, zMax, mat, true, true, wallBoxes);
  }
}

function buildWallWithOpeningsAlongZ(
  parent: THREE.Group,
  wallBoxes: HouseWallBox[],
  xMin: number,
  xMax: number,
  zMin: number,
  zMax: number,
  yMin: number,
  yMax: number,
  openings: Array<{ minZ: number; maxZ: number; minY: number; maxY: number }>,
  mat: THREE.Material,
): void {
  const sorted = [...openings].sort((a, b) => a.minZ - b.minZ);
  let curZ = zMin;
  for (const op of sorted) {
    if (op.minZ > curZ + 0.01) {
      addBoxMesh(parent, xMin, xMax, yMin, yMax, curZ, op.minZ, mat, true, true, wallBoxes);
    }
    if (op.minY > yMin + 0.01) {
      addBoxMesh(parent, xMin, xMax, yMin, op.minY, op.minZ, op.maxZ, mat, true, true, wallBoxes);
    }
    if (op.maxY < yMax - 0.01) {
      addBoxMesh(parent, xMin, xMax, op.maxY, yMax, op.minZ, op.maxZ, mat, true, true, wallBoxes);
    }
    curZ = op.maxZ;
  }
  if (curZ < zMax - 0.01) {
    addBoxMesh(parent, xMin, xMax, yMin, yMax, curZ, zMax, mat, true, true, wallBoxes);
  }
}

/**
 * Ultra-realistic 6-panel hardwood architectural door with PBR walnut grain,
 * beveled panel moldings, brass kickplate, 3 bronze butt hinges, lever handles +
 * escutcheon plates on both sides, keyhole cylinders, and sliding barrel bolt latch!
 */
function buildHingedDoor(
  parent: THREE.Group,
  hingeX: number,
  hingeZ: number,
  width: number,
  height: number,
  hingeSide: 'left' | 'right',
  woodMat: THREE.MeshStandardMaterial,
  woodDarkMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  withInteriorLatch: boolean,
): { pivot: THREE.Group; latchBoltMesh?: THREE.Mesh } {
  const pivot = new THREE.Group();
  pivot.position.set(hingeX, HOUSE_FLOOR_Y, hingeZ);
  const dir = hingeSide === 'left' ? 1 : -1;
  const leafT = 0.16;
  const cx = dir * (width * 0.5);

  // Core solid varnished walnut leaf
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.05, height - 0.04, leafT), woodMat);
  leaf.position.set(cx, height * 0.5, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  pivot.add(leaf);

  // Raised outer architectural stiles & rails molding
  const stileW = 0.24;
  for (const sOffset of [0.14, width - 0.14]) {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(stileW, height - 0.06, leafT + 0.045), woodDarkMat);
    stile.position.set(dir * sOffset, height * 0.5, 0);
    stile.castShadow = true;
    stile.receiveShadow = true;
    pivot.add(stile);
  }
  const railYs = [0.22, 1.18, 2.08, height - 0.16];
  const railHs = [0.34, 0.20, 0.18, 0.24];
  railYs.forEach((ry, i) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width - 0.24, railHs[i], leafT + 0.045), woodDarkMat);
    rail.position.set(cx, ry, 0);
    rail.castShadow = true;
    rail.receiveShadow = true;
    pivot.add(rail);
  });

  // 6 classic chamfered inset/raised panel medallions (3 rows × 2 columns)
  const panelRows = [
    { y: 0.70, h: 0.56 },
    { y: 1.63, h: 0.54 },
    { y: 2.58, h: 0.64 },
  ];
  const colOffsets = [width * 0.30, width * 0.70];
  const pW = width * 0.30;
  for (const pr of panelRows) {
    for (const co of colOffsets) {
      const bevel = new THREE.Mesh(new THREE.BoxGeometry(pW + 0.05, pr.h + 0.05, leafT + 0.02), woodDarkMat);
      bevel.position.set(dir * co, pr.y, 0);
      bevel.castShadow = true;
      bevel.receiveShadow = true;
      pivot.add(bevel);

      const core = new THREE.Mesh(new THREE.BoxGeometry(pW - 0.06, pr.h - 0.06, leafT + 0.055), woodMat);
      core.position.set(dir * co, pr.y, 0);
      core.castShadow = true;
      core.receiveShadow = true;
      pivot.add(core);
    }
  }

  // Brushed brass kickplate along bottom on both faces
  const kickGeo = new THREE.BoxGeometry(width - 0.22, 0.20, leafT + 0.052);
  const kick = new THREE.Mesh(kickGeo, brassMat);
  kick.position.set(cx, 0.14, 0);
  kick.receiveShadow = true;
  pivot.add(kick);

  // 3 realistic dark bronze butt hinges along hinge edge
  for (const hy of [0.58, height * 0.5, height - 0.58]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 10), bronzeMat);
    barrel.position.set(dir * 0.02, hy, -(leafT * 0.5 + 0.025));
    barrel.castShadow = true;
    pivot.add(barrel);
  }

  // Detailed lever handle + oval escutcheon backplate on BOTH sides
  const handleX = dir * (width - 0.32);
  for (const sideSign of [1, -1]) {
    const fz = sideSign * (leafT * 0.5 + 0.026);
    const esc = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.035), brassMat);
    esc.position.set(handleX, 1.18, fz);
    pivot.add(esc);

    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 10), brassMat);
    spindle.rotation.x = Math.PI * 0.5;
    spindle.position.set(handleX, 1.24, sideSign * (leafT * 0.5 + 0.075));
    pivot.add(spindle);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.048, 0.045), brassMat);
    lever.position.set(handleX - dir * 0.09, 1.24, sideSign * (leafT * 0.5 + 0.125));
    pivot.add(lever);

    // Keyhole cylinder on front door (both faces!)
    if (withInteriorLatch) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12), bronzeMat);
      cyl.rotation.x = Math.PI * 0.5;
      cyl.position.set(handleX, 1.07, sideSign * (leafT * 0.5 + 0.042));
      pivot.add(cyl);

      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.044, 0.05), new THREE.MeshBasicMaterial({ color: 0x0a0a0c }));
      slot.position.set(handleX, 1.07, sideSign * (leafT * 0.5 + 0.046));
      pivot.add(slot);
    }
  }

  let latchBoltMesh: THREE.Mesh | undefined;
  if (withInteriorLatch) {
    // Detailed metallic sliding barrel bolt latch ("pestillo") mounted on INSIDE face (-Z) of front door
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xd4dde8,
      roughness: 0.24,
      metalness: 0.92,
      envMapIntensity: 1.25,
    });
    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 0.04), bronzeMat);
    backPlate.position.set(dir * (width - 0.36), 1.50, -(leafT * 0.5 + 0.032));
    pivot.add(backPlate);

    // Two guide rings cradling the sliding steel bolt
    for (const gx of [width - 0.54, width - 0.26]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.018, 8, 12), bronzeMat);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.set(dir * gx, 1.50, -(leafT * 0.5 + 0.072));
      pivot.add(ring);
    }

    latchBoltMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.44, 12), steelMat);
    latchBoltMesh.rotation.z = Math.PI * 0.5;
    // Unlocked position: retracted; locked slides straight right into jamb strike plate!
    latchBoltMesh.position.set(dir * (width - 0.38), 1.50, -(leafT * 0.5 + 0.072));
    pivot.add(latchBoltMesh);

    const knobStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 8), steelMat);
    knobStem.rotation.x = Math.PI * 0.5;
    knobStem.position.set(0, -0.05, 0);
    latchBoltMesh.add(knobStem);

    const knobBall = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), brassMat);
    knobBall.position.set(0, -0.09, 0);
    latchBoltMesh.add(knobBall);
  }

  parent.add(pivot);
  return { pivot, latchBoltMesh };
}

function buildDistinctHangingKey(
  parent: THREE.Group,
  keyColor: string,
  keyStyle: PlanetHouseData['keyStyle'],
): THREE.Group {
  const hookBase = new THREE.Group();
  hookBase.position.copy(HOUSE_KEY_HOOK_LOCAL);

  const plaqueMat = new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.65, metalness: 0.08, envMapIntensity: 0.55 });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.07), plaqueMat);
  hookBase.add(plaque);

  const pegMat = new THREE.MeshStandardMaterial({ color: 0xd4b26a, roughness: 0.25, metalness: 0.90, envMapIntensity: 1.2 });
  const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 10), pegMat);
  peg.rotation.x = Math.PI * 0.5;
  peg.position.set(0, 0.08, -0.09);
  hookBase.add(peg);

  const keyGroup = new THREE.Group();
  keyGroup.position.set(0, 0.06, -0.14);
  const keyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(keyColor),
    roughness: 0.20,
    metalness: 0.92,
    envMapIntensity: 1.35,
    emissive: new THREE.Color(keyColor),
    emissiveIntensity: 0.18,
  });

  if (keyStyle === 'diamond') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 8, 4), keyMat);
    bow.position.set(0, -0.11, 0);
    bow.rotation.z = Math.PI * 0.25;
    keyGroup.add(bow);
  } else if (keyStyle === 'round') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 10, 18), keyMat);
    bow.position.set(0, -0.11, 0);
    keyGroup.add(bow);
  } else if (keyStyle === 'clover') {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + Math.PI * 0.5;
      const lobe = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.024, 8, 12), keyMat);
      lobe.position.set(Math.cos(a) * 0.072, -0.11 + Math.sin(a) * 0.072, 0);
      keyGroup.add(lobe);
    }
  } else {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 10, 16), keyMat);
    bow.position.set(0, -0.11, 0);
    bow.scale.set(0.82, 1.25, 1);
    keyGroup.add(bow);
  }

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.36, 8), keyMat);
  shaft.position.set(0, -0.37, 0);
  keyGroup.add(shaft);

  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.032), keyMat);
  tooth1.position.set(0.06, -0.47, 0);
  keyGroup.add(tooth1);
  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.048, 0.032), keyMat);
  tooth2.position.set(0.042, -0.54, 0);
  keyGroup.add(tooth2);

  hookBase.add(keyGroup);
  parent.add(hookBase);
  return keyGroup;
}

export function buildHouseModel(data: PlanetHouseData, tex: HouseSharedTextures): BuiltHouseModel {
  const group = new THREE.Group();
  const wallBoxes: HouseWallBox[] = [];
  const windowBlockerBoxes: HouseWallBox[] = [];

  // Stucco plaster walls: matte with crisp normal grain & realistic subtle diffuse bounce
  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(data.wallColor),
    map: tex.wall.albedoMap,
    normalMap: tex.wall.normalMap,
    normalScale: new THREE.Vector2(1.32, 1.32),
    roughnessMap: tex.wall.roughnessMap,
    roughness: 0.90,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(data.trimColor),
    roughness: 0.72,
    metalness: 0.04,
    envMapIntensity: 0.40,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xe3dde8,
    map: tex.wall.albedoMap,
    normalMap: tex.wall.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  // Dark/medium-dark gray slate floor: satin stone sheen so sunlight/moonlight reflects off the tiles!
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.floor.albedoMap,
    normalMap: tex.floor.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: tex.floor.roughnessMap,
    roughness: 0.62,
    metalness: 0.08,
    envMapIntensity: 0.78,
  });

  const foundationMat = new THREE.MeshStandardMaterial({
    color: 0x454952,
    map: tex.floor.albedoMap,
    roughness: 0.90,
    metalness: 0.04,
    envMapIntensity: 0.32,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(data.roofColor),
    map: tex.roof.albedoMap,
    normalMap: tex.roof.normalMap,
    normalScale: new THREE.Vector2(1.75, 1.75),
    roughnessMap: tex.roof.roughnessMap,
    roughness: 0.84,
    metalness: 0.06,
    envMapIntensity: 0.42,
  });

  const woodDoorMat = new THREE.MeshStandardMaterial({
    map: tex.door.albedoMap,
    normalMap: tex.door.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: tex.door.roughnessMap,
    roughness: 0.54,
    metalness: 0.06,
    envMapIntensity: 0.64,
  });

  const woodDarkMat = woodDoorMat.clone();
  woodDarkMat.color.setHex(0xc8b8ad);
  woodDarkMat.roughness = 0.50;

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdbb463,
    roughness: 0.22,
    metalness: 0.92,
    envMapIntensity: 1.22,
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x4e3c2b,
    roughness: 0.38,
    metalness: 0.84,
    envMapIntensity: 0.90,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xddebf7,
    transparent: true,
    opacity: 0.14,
    roughness: 0.06,
    metalness: 0.10,
    reflectivity: 0.9,
    envMapIntensity: 1.15,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // 1. Deep stone foundation (sinks -3.2 m so NO corner floats even on gentle slope) + dark gray slate floor
  addBoxMesh(group, -HOUSE_HALF_W - 0.24, HOUSE_HALF_W + 0.24, -3.2, HOUSE_FLOOR_Y - 0.02, -HOUSE_HALF_D - 0.24, HOUSE_HALF_D + 0.24, foundationMat, true, true);
  addBoxMesh(group, -HOUSE_INNER_HALF_W - 0.15, HOUSE_INNER_HALF_W + 0.15, HOUSE_FLOOR_Y - 0.05, HOUSE_FLOOR_Y, -HOUSE_INNER_HALF_D - 0.15, HOUSE_INNER_HALF_D + 0.15, floorMat, false, true);

  // Smooth wide front entrance threshold ramp flush with the clearing meadow (z: +12.0 -> +14.1)
  const rampGeo = new THREE.BoxGeometry(4.2, 0.58, 2.25);
  const ramp = new THREE.Mesh(rampGeo, foundationMat);
  ramp.position.set(0, -0.02, HOUSE_HALF_D + 0.96);
  ramp.rotation.x = 0.25;
  ramp.receiveShadow = true;
  ramp.castShadow = true;
  group.add(ramp);

  // Stone stoop step flush at threshold
  addBoxMesh(group, -2.1, 2.1, -0.8, HOUSE_FLOOR_Y - 0.01, HOUSE_HALF_D - 0.22, HOUSE_HALF_D + 0.34, foundationMat, false, true);

  // 2. Exterior walls with REAL window & door cutouts (windows end at EXACT door height 3.48 m!)
  // Front wall (+Z): wide doorway at x=0, 4 generous flanking windows
  const frontOpenings = [
    { minX: -11.2, maxX: -8.2, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minX: -6.2, maxX: -3.2, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minX: -HOUSE_DOOR_W * 0.5, maxX: HOUSE_DOOR_W * 0.5, minY: HOUSE_FLOOR_Y, maxY: HOUSE_FLOOR_Y + HOUSE_DOOR_H },
    { minX: 3.2, maxX: 6.2, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minX: 8.2, maxX: 11.2, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
  ];
  buildWallWithOpeningsAlongX(group, wallBoxes, HOUSE_HALF_D - HOUSE_WALL_T, HOUSE_HALF_D, -HOUSE_HALF_W, HOUSE_HALF_W, HOUSE_FLOOR_Y, HOUSE_CEIL_Y, frontOpenings, wallMat);
  [-9.7, -4.7, 4.7, 9.7].forEach((wx) => {
    addWindowFrame(group, 'z', HOUSE_FRONT_DOOR_Z, wx, 3.0, HOUSE_WIN_BOTTOM, HOUSE_WIN_TOP, HOUSE_WALL_T, trimMat, glassMat, windowBlockerBoxes);
  });

  // Back wall (-Z): 4 wide windows illuminating both spacious back rooms
  const backOpenings = [
    { minX: -11.0, maxX: -7.8, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minX: -5.2, maxX: -2.0, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minX: 2.0, maxX: 5.2, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minX: 7.8, maxX: 11.0, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
  ];
  buildWallWithOpeningsAlongX(group, wallBoxes, -HOUSE_HALF_D, -HOUSE_HALF_D + HOUSE_WALL_T, -HOUSE_HALF_W, HOUSE_HALF_W, HOUSE_FLOOR_Y, HOUSE_CEIL_Y, backOpenings, wallMat);
  [-9.4, -3.6, 3.6, 9.4].forEach((wx) => {
    addWindowFrame(group, 'z', -HOUSE_HALF_D + HOUSE_WALL_T * 0.5, wx, 3.2, HOUSE_WIN_BOTTOM, HOUSE_WIN_TOP, HOUSE_WALL_T, trimMat, glassMat, windowBlockerBoxes);
  });

  // Side walls (-X and +X): 4 wide windows along the 24 m depth
  const sideOpenings = [
    { minZ: -9.2, maxZ: -6.2, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minZ: -4.4, maxZ: -1.6, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minZ: 1.6, maxZ: 4.4, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
    { minZ: 6.2, maxZ: 9.2, minY: HOUSE_WIN_BOTTOM, maxY: HOUSE_WIN_TOP },
  ];
  buildWallWithOpeningsAlongZ(group, wallBoxes, -HOUSE_HALF_W, -HOUSE_HALF_W + HOUSE_WALL_T, -HOUSE_HALF_D + HOUSE_WALL_T, HOUSE_HALF_D - HOUSE_WALL_T, HOUSE_FLOOR_Y, HOUSE_CEIL_Y, sideOpenings, wallMat);
  buildWallWithOpeningsAlongZ(group, wallBoxes, HOUSE_HALF_W - HOUSE_WALL_T, HOUSE_HALF_W, -HOUSE_HALF_D + HOUSE_WALL_T, HOUSE_HALF_D - HOUSE_WALL_T, HOUSE_FLOOR_Y, HOUSE_CEIL_Y, sideOpenings, wallMat);
  [-7.7, -3.0, 3.0, 7.7].forEach((wz) => {
    const wWidth = Math.abs(wz) > 5 ? 3.0 : 2.8;
    addWindowFrame(group, 'x', -HOUSE_HALF_W + HOUSE_WALL_T * 0.5, wz, wWidth, HOUSE_WIN_BOTTOM, HOUSE_WIN_TOP, HOUSE_WALL_T, trimMat, glassMat, windowBlockerBoxes);
    addWindowFrame(group, 'x', HOUSE_HALF_W - HOUSE_WALL_T * 0.5, wz, wWidth, HOUSE_WIN_BOTTOM, HOUSE_WIN_TOP, HOUSE_WALL_T, trimMat, glassMat, windowBlockerBoxes);
  });

  // Corner pilasters for polished architectural silhouette
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBoxMesh(
        group,
        sx * HOUSE_HALF_W - 0.22,
        sx * HOUSE_HALF_W + 0.22,
        HOUSE_FLOOR_Y,
        HOUSE_CEIL_Y + 0.04,
        sz * HOUSE_HALF_D - 0.22,
        sz * HOUSE_HALF_D + 0.22,
        trimMat,
        true,
        true,
      );
    }
  }

  // 3. Interior partition walls (creating 3 HUGE empty rooms with 2 framed doorways!)
  const partOpenings = [
    { minX: HOUSE_LEFT_DOOR_X - HOUSE_DOOR_W * 0.5, maxX: HOUSE_LEFT_DOOR_X + HOUSE_DOOR_W * 0.5, minY: HOUSE_FLOOR_Y, maxY: HOUSE_FLOOR_Y + HOUSE_DOOR_H },
    { minX: HOUSE_RIGHT_DOOR_X - HOUSE_DOOR_W * 0.5, maxX: HOUSE_RIGHT_DOOR_X + HOUSE_DOOR_W * 0.5, minY: HOUSE_FLOOR_Y, maxY: HOUSE_FLOOR_Y + HOUSE_DOOR_H },
  ];
  buildWallWithOpeningsAlongX(group, wallBoxes, HOUSE_PART_Z - HOUSE_INT_T * 0.5, HOUSE_PART_Z + HOUSE_INT_T * 0.5, -HOUSE_INNER_HALF_W, HOUSE_INNER_HALF_W, HOUSE_FLOOR_Y, HOUSE_CEIL_Y, partOpenings, wallMat);
  addBoxMesh(group, -HOUSE_INT_T * 0.5, HOUSE_INT_T * 0.5, HOUSE_FLOOR_Y, HOUSE_CEIL_Y, -HOUSE_INNER_HALF_D, HOUSE_PART_Z - HOUSE_INT_T * 0.5, wallMat, true, true, wallBoxes);

  // Subtle architectural interior baseboards on perimeter walls
  const bbH = 0.20;
  addBoxMesh(group, -HOUSE_INNER_HALF_W, HOUSE_INNER_HALF_W, HOUSE_FLOOR_Y, HOUSE_FLOOR_Y + bbH, -HOUSE_INNER_HALF_D, -HOUSE_INNER_HALF_D + 0.05, trimMat, false, true);
  addBoxMesh(group, -HOUSE_INNER_HALF_W, -HOUSE_INNER_HALF_W + 0.05, HOUSE_FLOOR_Y, HOUSE_FLOOR_Y + bbH, -HOUSE_INNER_HALF_D, HOUSE_INNER_HALF_D, trimMat, false, true);
  addBoxMesh(group, HOUSE_INNER_HALF_W - 0.05, HOUSE_INNER_HALF_W, HOUSE_FLOOR_Y, HOUSE_FLOOR_Y + bbH, -HOUSE_INNER_HALF_D, HOUSE_INNER_HALF_D, trimMat, false, true);

  // Full-depth door casings on ALL 3 doorways (front includes brass strike keeper for the latch!)
  addDoorJambCasing(group, HOUSE_FRONT_DOOR_X, HOUSE_FRONT_DOOR_Z, HOUSE_DOOR_W, HOUSE_DOOR_H, HOUSE_WALL_T, trimMat, true, brassMat);
  addDoorJambCasing(group, HOUSE_LEFT_DOOR_X, HOUSE_PART_Z, HOUSE_DOOR_W, HOUSE_DOOR_H, HOUSE_INT_T, trimMat, false, bronzeMat);
  addDoorJambCasing(group, HOUSE_RIGHT_DOOR_X, HOUSE_PART_Z, HOUSE_DOOR_W, HOUSE_DOOR_H, HOUSE_INT_T, trimMat, false, bronzeMat);

  // 4. Solid flat ceiling slab (casts crisp shadow over interior!) + pitched shingled roof
  addBoxMesh(group, -HOUSE_HALF_W - 0.16, HOUSE_HALF_W + 0.16, HOUSE_CEIL_Y, HOUSE_CEIL_Y + 0.28, -HOUSE_HALF_D - 0.16, HOUSE_HALF_D + 0.16, ceilingMat, true, true);

  const overX = 0.90;
  const overZ = 0.90;
  const ridgeRun = HOUSE_W + overX * 2;
  const halfSpan = HOUSE_HALF_D + overZ;
  const rise = HOUSE_ROOF_PEAK_Y - (HOUSE_CEIL_Y + 0.18);
  const slopeLen = Math.hypot(halfSpan, rise) + 0.30;
  const slopeAngle = Math.atan2(rise, halfSpan);

  const roofSlopeGeo = new THREE.BoxGeometry(ridgeRun, 0.30, slopeLen);
  const frontSlope = new THREE.Mesh(roofSlopeGeo, roofMat);
  frontSlope.position.set(0, HOUSE_CEIL_Y + 0.18 + rise * 0.5, halfSpan * 0.5);
  frontSlope.rotation.x = slopeAngle;
  frontSlope.castShadow = true;
  frontSlope.receiveShadow = true;
  group.add(frontSlope);

  const backSlope = new THREE.Mesh(roofSlopeGeo, roofMat);
  backSlope.position.set(0, HOUSE_CEIL_Y + 0.18 + rise * 0.5, -halfSpan * 0.5);
  backSlope.rotation.x = -slopeAngle;
  backSlope.castShadow = true;
  backSlope.receiveShadow = true;
  group.add(backSlope);

  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(ridgeRun + 0.14, 0.28, 0.52), trimMat);
  ridgeCap.position.set(0, HOUSE_ROOF_PEAK_Y + 0.12, 0);
  ridgeCap.castShadow = true;
  group.add(ridgeCap);

  // Solid triangular gable wall infills on left & right sides under pitched roof
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-HOUSE_HALF_D, 0);
  gableShape.lineTo(HOUSE_HALF_D, 0);
  gableShape.lineTo(0, rise + 0.08);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: HOUSE_WALL_T, bevelEnabled: false });
  gableGeo.rotateY(Math.PI * 0.5);
  const leftGable = new THREE.Mesh(gableGeo, wallMat);
  leftGable.position.set(-HOUSE_HALF_W, HOUSE_CEIL_Y + 0.14, 0);
  leftGable.castShadow = true;
  leftGable.receiveShadow = true;
  group.add(leftGable);
  const rightGable = new THREE.Mesh(gableGeo, wallMat);
  rightGable.position.set(HOUSE_HALF_W - HOUSE_WALL_T, HOUSE_CEIL_Y + 0.14, 0);
  rightGable.castShadow = true;
  rightGable.receiveShadow = true;
  group.add(rightGable);

  // 5. Realistic hinged 6-panel walnut doors (front exterior door + interior latch, 2 room doors)
  const frontBuilt = buildHingedDoor(
    group,
    HOUSE_FRONT_DOOR_X - HOUSE_DOOR_W * 0.5,
    HOUSE_FRONT_DOOR_Z,
    HOUSE_DOOR_W,
    HOUSE_DOOR_H,
    'left',
    woodDoorMat,
    woodDarkMat,
    brassMat,
    bronzeMat,
    true,
  );
  const leftBuilt = buildHingedDoor(
    group,
    HOUSE_LEFT_DOOR_X - HOUSE_DOOR_W * 0.5,
    HOUSE_PART_Z,
    HOUSE_DOOR_W,
    HOUSE_DOOR_H,
    'left',
    woodDoorMat,
    woodDarkMat,
    brassMat,
    bronzeMat,
    false,
  );
  const rightBuilt = buildHingedDoor(
    group,
    HOUSE_RIGHT_DOOR_X + HOUSE_DOOR_W * 0.5,
    HOUSE_PART_Z,
    HOUSE_DOOR_W,
    HOUSE_DOOR_H,
    'right',
    woodDoorMat,
    woodDarkMat,
    brassMat,
    bronzeMat,
    false,
  );

  // 6. Distinct hanging key near front entrance INSIDE the house
  const keyHangGroup = buildDistinctHangingKey(group, data.keyColor, data.keyStyle);

  const frontDoorBox: HouseWallBox = {
    minX: HOUSE_FRONT_DOOR_X - HOUSE_DOOR_W * 0.5,
    maxX: HOUSE_FRONT_DOOR_X + HOUSE_DOOR_W * 0.5,
    minY: HOUSE_FLOOR_Y,
    maxY: HOUSE_FLOOR_Y + HOUSE_DOOR_H,
    minZ: HOUSE_HALF_D - HOUSE_WALL_T,
    maxZ: HOUSE_HALF_D,
    isDoor: 'front',
  };
  const leftDoorBox: HouseWallBox = {
    minX: HOUSE_LEFT_DOOR_X - HOUSE_DOOR_W * 0.5,
    maxX: HOUSE_LEFT_DOOR_X + HOUSE_DOOR_W * 0.5,
    minY: HOUSE_FLOOR_Y,
    maxY: HOUSE_FLOOR_Y + HOUSE_DOOR_H,
    minZ: HOUSE_PART_Z - HOUSE_INT_T * 0.5,
    maxZ: HOUSE_PART_Z + HOUSE_INT_T * 0.5,
    isDoor: 'left',
  };
  const rightDoorBox: HouseWallBox = {
    minX: HOUSE_RIGHT_DOOR_X - HOUSE_DOOR_W * 0.5,
    maxX: HOUSE_RIGHT_DOOR_X + HOUSE_DOOR_W * 0.5,
    minY: HOUSE_FLOOR_Y,
    maxY: HOUSE_FLOOR_Y + HOUSE_DOOR_H,
    minZ: HOUSE_PART_Z - HOUSE_INT_T * 0.5,
    maxZ: HOUSE_PART_Z + HOUSE_INT_T * 0.5,
    isDoor: 'right',
  };

  return {
    group,
    wallBoxes,
    windowBlockerBoxes,
    frontDoorPivot: frontBuilt.pivot,
    leftDoorPivot: leftBuilt.pivot,
    rightDoorPivot: rightBuilt.pivot,
    latchBoltMesh: frontBuilt.latchBoltMesh!,
    keyHangGroup,
    frontDoorBox,
    leftDoorBox,
    rightDoorBox,
  };
}

/**
 * Ray-vs-AABB slab intersection returning smallest entry t in [0, 1] or null.
 * Used by interior camera AND swept wall/door anti-tunneling collision.
 */
export function raycastHouseWallBoxes(
  ox: number,
  oy: number,
  oz: number,
  tx: number,
  ty: number,
  tz: number,
  boxes: HouseWallBox[],
): number | null {
  const dx = tx - ox;
  const dy = ty - oy;
  const dz = tz - oz;
  let bestT = 2.0;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    let tMin = 0.0;
    let tMax = 1.0;

    if (Math.abs(dx) < 1e-6) {
      if (ox < b.minX || ox > b.maxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (b.minX - ox) * inv;
      let t2 = (b.maxX - ox) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dy) < 1e-6) {
      if (oy < b.minY || oy > b.maxY) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (b.minY - oy) * inv;
      let t2 = (b.maxY - oy) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (oz < b.minZ || oz > b.maxZ) continue;
    } else {
      const inv = 1 / dz;
      let t1 = (b.minZ - oz) * inv;
      let t2 = (b.maxZ - oz) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMin > 0 && tMin < bestT) {
      bestT = tMin;
    }
  }

  return bestT <= 1.0 ? bestT : null;
}
