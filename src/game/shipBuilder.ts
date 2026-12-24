import * as THREE from 'three';
import {
  SHIP_DECK_Y,
  SHIP_HULL_HALF_L,
  SHIP_HULL_HALF_W,
  SHIP_WALL_Y,
  type PlanetShipSpawnData,
} from '../shared/planetMath';
import type { PlaygroundPBRSet } from './textures';

/**
 * Exact local coordinates of all 7 seats inside each open-top hover-ship (+Z is forward).
 * Indices 0..5 are passenger seats (2 neat rows of 3); index 6 is the centered front driver seat.
 */
export const SHIP_SEAT_LOCAL_COORDS: ReadonlyArray<{ x: number; y: number; z: number; isDriver: boolean }> = [
  // Passenger Row 1 (front passenger row)
  { x: -1.36, y: SHIP_DECK_Y + 0.36, z: -0.25, isDriver: false },
  { x: 0.0, y: SHIP_DECK_Y + 0.36, z: -0.25, isDriver: false },
  { x: 1.36, y: SHIP_DECK_Y + 0.36, z: -0.25, isDriver: false },
  // Passenger Row 2 (rear passenger row)
  { x: -1.36, y: SHIP_DECK_Y + 0.36, z: -2.05, isDriver: false },
  { x: 0.0, y: SHIP_DECK_Y + 0.36, z: -2.05, isDriver: false },
  { x: 1.36, y: SHIP_DECK_Y + 0.36, z: -2.05, isDriver: false },
  // Driver seat (front center behind console & sleek low windshield)
  { x: 0.0, y: SHIP_DECK_Y + 0.40, z: 1.85, isDriver: true },
];

export interface ShipSharedTextures {
  metalPbr: PlaygroundPBRSet;
  deckPbr: PlaygroundPBRSet;
  seatPbr: PlaygroundPBRSet;
  contactShadowTex: THREE.CanvasTexture;
}

export interface ShipBuildResult {
  group: THREE.Group;
  hullVisualGroup: THREE.Group;   // subtly tilts/banks during flight without disturbing seat collision math
  seatAnchors: THREE.Object3D[];  // 7 upright seat anchor transforms facing +Z forward
  hoverPlumes: THREE.Mesh[];      // 4 underside lift plume cones
  rearPlumes: THREE.Mesh[];       // 2 rear forward thruster plumes
  yokeMesh: THREE.Group;          // turns gently with steering input
  groundShadow: THREE.Mesh;       // world-space soft shadow mesh positioned below ship on terrain
  dispose: () => void;
}

export function buildDarkPinkShipModel(
  spec: PlanetShipSpawnData,
  shared: ShipSharedTextures,
): ShipBuildResult {
  const group = new THREE.Group();
  const hullVisualGroup = new THREE.Group();
  group.add(hullVisualGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Glossy realistic metallic dark-pink paint reflecting Sun, Moon & sky!
  const hullMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.baseColor),
      map: shared.metalPbr.map,
      bumpMap: shared.metalPbr.bumpMap,
      bumpScale: 0.025,
      roughnessMap: shared.metalPbr.roughnessMap,
      metalness: 0.82,
      roughness: 0.19,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 1.0,
      envMapIntensity: 1.65,
    }),
  );

  // Subtle lighter metallic accent panels for depth & silhouette clarity
  const accentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.accentColor),
      map: shared.metalPbr.map,
      roughnessMap: shared.metalPbr.roughnessMap,
      metalness: 0.74,
      roughness: 0.22,
      clearcoat: 0.96,
      clearcoatRoughness: 0.11,
      reflectivity: 1.0,
      envMapIntensity: 1.5,
    }),
  );

  // Brushed gold / chrome trim rail
  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.trimColor),
      metalness: 0.92,
      roughness: 0.18,
      envMapIntensity: 1.45,
    }),
  );

  // Detailed brushed non-slip open deck flooring with diamond treads & rivets
  const deckMat = track(
    new THREE.MeshStandardMaterial({
      map: shared.deckPbr.map,
      bumpMap: shared.deckPbr.bumpMap,
      bumpScale: 0.055,
      roughnessMap: shared.deckPbr.roughnessMap,
      metalness: 0.36,
      roughness: 0.56,
      envMapIntensity: 1.15,
    }),
  );

  // Luxury quilted diamond-stitched upholstery seats (crisp contrast against metallic hull!)
  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.seatColor),
      map: shared.seatPbr.map,
      bumpMap: shared.seatPbr.bumpMap,
      bumpScale: 0.048,
      roughnessMap: shared.seatPbr.roughnessMap,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );

  const driverSeatMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentColor).multiplyScalar(0.82),
      map: shared.seatPbr.map,
      bumpMap: shared.seatPbr.bumpMap,
      bumpScale: 0.052,
      roughnessMap: shared.seatPbr.roughnessMap,
      roughness: 0.62,
      metalness: 0.14,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffd6ea'),
      transparent: true,
      opacity: 0.34,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 1.6,
      side: THREE.DoubleSide,
    }),
  );

  const darkSkidMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x261d24,
      metalness: 0.62,
      roughness: 0.42,
    }),
  );

  const thrusterRingMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff8cc6'),
      emissive: new THREE.Color('#ff4ca3'),
      emissiveIntensity: 1.15,
      metalness: 0.5,
      roughness: 0.2,
    }),
  );

  const plumeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff85c8,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );

  const hw = SHIP_HULL_HALF_W;
  const hl = SHIP_HULL_HALF_L;

  // 1. Lower sculpted chassis base slab (sits above skids, forms solid floor underside)
  const hullBaseGeo = track(new THREE.BoxGeometry(hw * 2 - 0.12, 0.48, hl * 2 - 0.35));
  const hullBase = new THREE.Mesh(hullBaseGeo, hullMat);
  hullBase.position.set(0, SHIP_DECK_Y - 0.24, 0);
  hullBase.castShadow = true;
  hullBase.receiveShadow = true;
  hullVisualGroup.add(hullBase);

  // Aerodynamic nose wedge (+Z front)
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-hw + 0.06, 0);
  noseShape.quadraticCurveTo(-hw * 0.72, 1.35, 0, 1.55);
  noseShape.quadraticCurveTo(hw * 0.72, 1.35, hw - 0.06, 0);
  noseShape.closePath();
  const noseGeo = track(
    new THREE.ExtrudeGeometry(noseShape, {
      depth: 0.58,
      bevelEnabled: true,
      bevelThickness: 0.10,
      bevelSize: 0.08,
      bevelSegments: 3,
    }),
  );
  const noseMesh = new THREE.Mesh(noseGeo, hullMat);
  noseMesh.rotation.x = Math.PI * 0.5;
  noseMesh.position.set(0, SHIP_DECK_Y + 0.28, hl - 0.18);
  noseMesh.castShadow = true;
  noseMesh.receiveShadow = true;
  hullVisualGroup.add(noseMesh);

  // Center metallic racing stripe along nose
  const stripeGeo = track(new THREE.BoxGeometry(0.46, 0.06, 1.35));
  const stripe = new THREE.Mesh(stripeGeo, trimMat);
  stripe.position.set(0, SHIP_DECK_Y + 0.42, hl + 0.48);
  hullVisualGroup.add(stripe);

  // 2. Solid walkable open-top deck floor (ZERO roof!)
  const deckGeo = track(new THREE.BoxGeometry(hw * 2 - 0.42, 0.08, hl * 2 - 0.65));
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.position.set(0, SHIP_DECK_Y - 0.02, -0.05);
  deckMesh.receiveShadow = true;
  hullVisualGroup.add(deckMesh);

  // 3. Sculpted open-top side walls, bow fascia & rear transom (low & sleek, NO roof!)
  const wallH = SHIP_WALL_Y - SHIP_DECK_Y;
  const sideWallGeo = track(new THREE.BoxGeometry(0.28, wallH, hl * 2 - 0.3));
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(sideWallGeo, hullMat);
    wall.position.set(sx * (hw - 0.14), SHIP_DECK_Y + wallH * 0.5, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    hullVisualGroup.add(wall);

    // Side metallic flare wing accent
    const flareGeo = track(new THREE.BoxGeometry(0.20, 0.24, hl * 1.48));
    const flare = new THREE.Mesh(flareGeo, accentMat);
    flare.position.set(sx * (hw + 0.06), SHIP_DECK_Y - 0.14, -0.15);
    flare.castShadow = true;
    hullVisualGroup.add(flare);

    // Polished top trim rail running along side gunwale
    const railGeo = track(new THREE.BoxGeometry(0.14, 0.09, hl * 1.92));
    const rail = new THREE.Mesh(railGeo, trimMat);
    rail.position.set(sx * (hw - 0.14), SHIP_WALL_Y + 0.04, 0);
    hullVisualGroup.add(rail);
  }

  // Front bow wall (+Z)
  const frontWallGeo = track(new THREE.BoxGeometry(hw * 2, wallH + 0.12, 0.32));
  const frontWall = new THREE.Mesh(frontWallGeo, hullMat);
  frontWall.position.set(0, SHIP_DECK_Y + (wallH + 0.12) * 0.5, hl - 0.16);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  hullVisualGroup.add(frontWall);

  // Rear transom wall (-Z)
  const rearWallGeo = track(new THREE.BoxGeometry(hw * 2, wallH + 0.18, 0.34));
  const rearWall = new THREE.Mesh(rearWallGeo, hullMat);
  rearWall.position.set(0, SHIP_DECK_Y + (wallH + 0.18) * 0.5, -hl + 0.17);
  rearWall.castShadow = true;
  rearWall.receiveShadow = true;
  hullVisualGroup.add(rearWall);

  // Twin rear stabilizer fins (gives unmistakable spacecraft silhouette without blocking sky!)
  const finGeo = track(new THREE.BoxGeometry(0.18, 0.95, 1.55));
  for (const sx of [-1, 1]) {
    const fin = new THREE.Mesh(finGeo, accentMat);
    fin.position.set(sx * (hw - 0.10), SHIP_WALL_Y + 0.34, -hl + 0.72);
    fin.rotation.z = sx * -0.22;
    fin.castShadow = true;
    hullVisualGroup.add(fin);

    const finTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.10, 1.58)), trimMat);
    finTrim.position.set(sx * (hw + 0.02), SHIP_WALL_Y + 0.80, -hl + 0.72);
    finTrim.rotation.z = sx * -0.22;
    hullVisualGroup.add(finTrim);
  }

  // 4. Sleek curved low tinted windshield (strictly open-top — zero roof!)
  const windGeo = track(new THREE.CylinderGeometry(hw * 0.92, hw * 0.95, 0.86, 20, 1, true, -0.78, 1.56));
  const windMesh = new THREE.Mesh(windGeo, glassMat);
  windMesh.position.set(0, SHIP_WALL_Y + 0.24, hl - 1.55);
  windMesh.rotation.x = -0.34;
  hullVisualGroup.add(windMesh);

  // Polished windshield top lip frame
  const windFrameGeo = track(new THREE.TorusGeometry(hw * 0.93, 0.045, 8, 22, 1.56));
  const windFrame = new THREE.Mesh(windFrameGeo, trimMat);
  windFrame.position.set(0, SHIP_WALL_Y + 0.63, hl - 1.68);
  windFrame.rotation.x = Math.PI * 0.5 - 0.34;
  windFrame.rotation.z = Math.PI * 0.5 - 0.78;
  hullVisualGroup.add(windFrame);

  // 5. Front driver control console & steering yoke (seat 6)
  const consoleBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.68, 0.78)), hullMat);
  consoleBase.position.set(0, SHIP_DECK_Y + 0.34, hl - 0.88);
  consoleBase.castShadow = true;
  hullVisualGroup.add(consoleBase);

  const screenMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffb3da }),
  );
  const screen = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 0.24, 0.04)), screenMat);
  screen.position.set(0, SHIP_DECK_Y + 0.56, hl - 1.28);
  screen.rotation.x = -0.35;
  hullVisualGroup.add(screen);

  const yokeMesh = new THREE.Group();
  yokeMesh.position.set(0, SHIP_DECK_Y + 0.72, hl - 1.32);
  const yokeHub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 12)), trimMat);
  yokeHub.rotation.x = Math.PI * 0.42;
  yokeMesh.add(yokeHub);
  const yokeBar = new THREE.Mesh(track(new THREE.TorusGeometry(0.28, 0.045, 8, 16, Math.PI)), darkSkidMat);
  yokeBar.rotation.z = Math.PI;
  yokeBar.position.set(0, 0.04, -0.06);
  yokeMesh.add(yokeBar);
  hullVisualGroup.add(yokeMesh);

  // Dual glowing front headlights
  const headlightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff5e0 }));
  for (const sx of [-1, 1]) {
    const hlMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.16, 0.10)), headlightMat);
    hlMesh.position.set(sx * 1.25, SHIP_DECK_Y + 0.22, hl + 0.52);
    hullVisualGroup.add(hlMesh);
  }

  // 6. Landing skids resting flush on ground at y = 0
  const skidGeo = track(new THREE.BoxGeometry(0.26, 0.18, hl * 1.52));
  const strutGeo = track(new THREE.CylinderGeometry(0.08, 0.10, SHIP_DECK_Y - 0.32, 8));
  for (const sx of [-1, 1]) {
    const skid = new THREE.Mesh(skidGeo, darkSkidMat);
    skid.position.set(sx * (hw - 0.52), 0.09, -0.1);
    skid.castShadow = true;
    skid.receiveShadow = true;
    hullVisualGroup.add(skid);

    for (const sz of [-2.1, 1.85]) {
      const strut = new THREE.Mesh(strutGeo, trimMat);
      strut.position.set(sx * (hw - 0.52), 0.18 + (SHIP_DECK_Y - 0.32) * 0.5, sz);
      strut.castShadow = true;
      hullVisualGroup.add(strut);
    }
  }

  // 7. 4 underside hover-thruster pods + 2 rear main engine nacelles with dynamic glow plumes
  const hoverPlumes: THREE.Mesh[] = [];
  const podGeo = track(new THREE.CylinderGeometry(0.42, 0.50, 0.24, 16));
  const ringGeo = track(new THREE.TorusGeometry(0.36, 0.055, 8, 18));
  const plumeGeo = track(new THREE.ConeGeometry(0.40, 1.9, 14, 1, true));
  for (const sx of [-1, 1]) {
    for (const sz of [-2.3, 2.0]) {
      const px = sx * (hw - 0.62);
      const pod = new THREE.Mesh(podGeo, darkSkidMat);
      pod.position.set(px, SHIP_DECK_Y - 0.52, sz);
      hullVisualGroup.add(pod);

      const ring = new THREE.Mesh(ringGeo, thrusterRingMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(px, SHIP_DECK_Y - 0.63, sz);
      hullVisualGroup.add(ring);

      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set(px, SHIP_DECK_Y - 1.52, sz);
      plume.rotation.x = Math.PI;
      hullVisualGroup.add(plume);
      hoverPlumes.push(plume);
    }
  }

  const rearPlumes: THREE.Mesh[] = [];
  const nacelleGeo = track(new THREE.CylinderGeometry(0.34, 0.42, 0.72, 16));
  const rearPlumeGeo = track(new THREE.ConeGeometry(0.34, 2.4, 14, 1, true));
  for (const sx of [-1.18, 1.18]) {
    const nac = new THREE.Mesh(nacelleGeo, darkSkidMat);
    nac.rotation.x = Math.PI * 0.5;
    nac.position.set(sx, SHIP_DECK_Y + 0.02, -hl - 0.14);
    nac.castShadow = true;
    hullVisualGroup.add(nac);

    const rRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.30, 0.05, 8, 16)), thrusterRingMat);
    rRing.position.set(sx, SHIP_DECK_Y + 0.02, -hl - 0.50);
    hullVisualGroup.add(rRing);

    const rPlume = new THREE.Mesh(rearPlumeGeo, plumeMat);
    rPlume.rotation.x = -Math.PI * 0.5;
    rPlume.position.set(sx, SHIP_DECK_Y + 0.02, -hl - 1.72);
    hullVisualGroup.add(rPlume);
    rearPlumes.push(rPlume);
  }

  // 8. SEVEN sculpted realistic seats: 6 passenger seats + 1 centered front captain/driver seat!
  const seatAnchors: THREE.Object3D[] = [];
  const cushionGeo = track(new THREE.BoxGeometry(0.92, 0.22, 0.86));
  const backGeo = track(new THREE.BoxGeometry(0.92, 0.68, 0.18));
  const driverBackGeo = track(new THREE.BoxGeometry(1.02, 0.86, 0.20));
  const armGeo = track(new THREE.BoxGeometry(0.10, 0.20, 0.66));

  SHIP_SEAT_LOCAL_COORDS.forEach((sc) => {
    const mat = sc.isDriver ? driverSeatMat : seatMat;
    const seatBaseY = SHIP_DECK_Y;

    // Metallic seat pedestal
    const ped = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.24, 0.42)), trimMat);
    ped.position.set(sc.x, seatBaseY + 0.12, sc.z);
    hullVisualGroup.add(ped);

    // Cushion
    const cush = new THREE.Mesh(cushionGeo, mat);
    cush.position.set(sc.x, seatBaseY + 0.28, sc.z);
    cush.castShadow = true;
    cush.receiveShadow = true;
    hullVisualGroup.add(cush);

    // Backrest angled slightly back
    const back = new THREE.Mesh(sc.isDriver ? driverBackGeo : backGeo, mat);
    back.position.set(sc.x, seatBaseY + (sc.isDriver ? 0.72 : 0.64), sc.z - 0.36);
    back.rotation.x = -0.14;
    back.castShadow = true;
    hullVisualGroup.add(back);

    // Gold headrest trim strip on driver seat so seat 7 ("Conducir") reads unmistakably!
    if (sc.isDriver) {
      const badge = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.10, 0.22)), trimMat);
      badge.position.set(sc.x, seatBaseY + 1.18, sc.z - 0.43);
      hullVisualGroup.add(badge);
    }

    // Subtle armrests
    for (const ax of [-0.46, 0.46]) {
      const arm = new THREE.Mesh(armGeo, trimMat);
      arm.position.set(sc.x + ax, seatBaseY + 0.46, sc.z - 0.04);
      hullVisualGroup.add(arm);
    }

    // Exact cat seating anchor (upright facing +Z forward)
    const anchor = new THREE.Object3D();
    anchor.position.set(sc.x, sc.y, sc.z);
    hullVisualGroup.add(anchor);
    seatAnchors.push(anchor);
  });

  // Soft ground shadow projected under ship while hovering/flying inside planet atmosphere
  const shadowGeo = track(new THREE.PlaneGeometry(hw * 2.5, hl * 2.35));
  shadowGeo.rotateX(-Math.PI * 0.5);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shared.contactShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  const groundShadow = new THREE.Mesh(shadowGeo, shadowMat);

  return {
    group,
    hullVisualGroup,
    seatAnchors,
    hoverPlumes,
    rearPlumes,
    yokeMesh,
    groundShadow,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
