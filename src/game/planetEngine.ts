import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CatDNA,
  CatGender,
  CatStats,
  CatVoiceDNA,
  ChatMessage,
  DroppedItemState,
  EmoteType,
  FriendEntry,
  FruitKind,
  HeldItemState,
  HouseDoorNetState,
  PlayerNetState,
  QuatTuple,
  SavedPlayerRecord,
  SeesawNetState,
  ShipNetState,
  SurfaceType,
  SwingNetState,
  Vec3Tuple,
  WorldClockState,
  YarnBallNetState,
} from '../shared/types';
import {
  GRAVITY_ACCEL,
  MOON_GRAVITY_ACCEL,
  MOON_GRAVITY_RANGE,
  MOON_RADIUS,
  PLANET2_CENTER,
  PLANET2_GRAVITY_ACCEL,
  PLANET2_RADIUS,
  PLANET2_SHIP_GRAVITY_ACCEL,
  PLANET2_SHIP_GRAVITY_MAX_ALT,
  PLANET_RADIUS,
  SHIP_DECK_Y,
  SHIP_GRAVITY_ACCEL,
  SHIP_GRAVITY_MAX_ALT,
  SHIP_HULL_HALF_L,
  SHIP_HULL_HALF_W,
  SUN_RADIUS,
  computeCatGrowthScale,
  formatCatAgeSpanish,
  generatePlanetProps,
  getCatLifeStageLabel,
  getPlanet2CelestialPositions,
  getPlanet2DryGrassFactor,
  getPlanet2Elevation,
  getPlanet2SurfaceRadius,
  getPlanet2SurfaceTypeAt,
  getPlanet2TerrainNormal,
  getPlanetElevation,
  getPlanetSurfaceRadius,
  getPlanetTerrainNormal,
  getSurfaceTypeAt,
  sampleSummerYellowPatch,
  type PlanetHouseData,
} from '../shared/planetMath';
import {
  createFoundingUnicorns,
  getUnicornGrowthProgress,
  getUnicornPregnancyProgress,
  getUnicornVisualScale,
  type UnicornHudInfo,
  type UnicornNetState,
} from '../shared/unicornGenetics';
import { buildUnicornRig, updateUnicornAnimation, type UnicornRig } from './unicornMesh';
import {
  createBarkTexture,
  createBlossomTexture,
  createBrushedGoldTextureSet,
  createBurgundyLacquerTextureSet,
  createBurgundyPinkSpotSlideTextureSet,
  createContactShadowTexture,
  createDarkPinkMetalTextureSet,
  createDeckPlankTextureSet,
  createHouseDoorTextures,
  createHouseFloorTextures,
  createHouseRoofTextures,
  createHouseWallTextures,
  createRealisticTerrainTextures,
  createRockTextures,
  createRopeTextureSet,
  createShipDeckTextureSet,
  createShipMetalTextureSet,
  createShipSeatTextureSet,
  createWoodTexture,
  createYarnTexture,
  type PlaygroundPBRSet,
  type TerrainTextureSet,
} from './textures';
import { pickUniqueGenderedName } from '../shared/catMorphology';
import {
  buildDualSlideTowerModel,
  buildSeesawModel,
  buildTripleSwingModel,
  createPlaygroundMaterials,
  type SeesawBuildResult,
  type SlideTowerBuildResult,
  type SwingBuildResult,
} from './playgroundBuilders';
import {
  buildDarkPinkShipModel,
  SHIP_SEAT_LOCAL_COORDS,
  type ShipBuildResult,
} from './shipBuilder';
import {
  buildHouseModel,
  HOUSE_CEIL_Y,
  HOUSE_DOOR_W,
  HOUSE_FLOOR_Y,
  HOUSE_FRONT_DOOR_X,
  HOUSE_FRONT_DOOR_Z,
  HOUSE_HALF_D,
  HOUSE_HALF_W,
  HOUSE_INNER_HALF_D,
  HOUSE_INNER_HALF_W,
  HOUSE_KEY_HOOK_LOCAL,
  HOUSE_LEFT_DOOR_X,
  HOUSE_PART_Z,
  HOUSE_RIGHT_DOOR_X,
  HOUSE_ROOF_PEAK_Y,
  raycastHouseWallBoxes,
  type BuiltHouseModel,
  type HouseSharedTextures,
  type HouseWallBox,
} from './houses';
import {
  buildUniqueCatRig,
  disposeCatRig,
  setCatHeldItem,
  triggerCatMeowAnimation,
  updateCatNametag,
  updateCatAnimation,
  updateCatChatBubble,
  type CatRig,
} from './catMesh';
import { RealisticSkyAndClouds, type SkyTelemetry } from './skyAndClouds';
import { PlanetAudioEngine } from './audio';
import {
  MultiplayerClient,
  generateLocalCatDNA,
  loadFriendsBackup,
  loadHouseKeysBackup,
  loadLocalPlayerRecord,
  loadStatsBackup,
  saveFriendsBackup,
  saveHouseKeysBackup,
  saveLocalPlayerRecord,
  saveStatsBackup,
} from './multiplayer';

export interface InteractPrompt {
  kind: 'tree_fruit' | 'potato_plant' | 'dropped_item';
  label: string;       // e.g. 'Quitar' or 'Recoger'
  itemName: string;    // e.g. 'Durazno', 'Cerezas', 'Ciruela', 'Papa'
  targetId: number | string;
}

export interface PlaygroundUIState {
  ridingSeesaw: {
    id: number;
    side: 'A' | 'B';
    seatIdx: number;
    countA: number;
    countB: number;
    statusMessage: string | null;
    isBalanced: boolean;
  } | null;
  ridingSwing: {
    id: number;
    level: 0 | 1 | 2;
    seatIdx: number;
  } | null;
  isSliding: boolean;
  nearbySeesaw: { id: number; side: 'A' | 'B' } | null;
  nearbySwing: { id: number; availableLevels: Array<0 | 1 | 2> } | null;
  nearbySlide: { towerId: number; slideIdx: 0 | 1; kind: 'curved' | 'straight' } | null;
  ridingShip: {
    id: number;
    seatIdx: number;
    isDriver: boolean;
    altitude: number;
    isInSpace: boolean;
  } | null;
  nearbyShip: {
    id: number;
    closestPassengerSeat: number | null;
    driverAvailable: boolean;
    availableSeats: Array<{
      seatIdx: number;
      isDriver: boolean;
      isClosest: boolean;
      label: string;
    }>;
  } | null;
}

export interface ShipSeatScreenPrompt {
  shipId: number;
  seatIdx: number;
  isDriver: boolean;
  isClosest: boolean;
  label: string;
  screenX: number;
  screenY: number;
  onScreen: boolean;
}

export interface HudSnapshot {
  connected: boolean;
  onlineCount: number;
  selfDNA: CatDNA | null;
  needsGenderChoice: boolean;
  phaseLabel: SkyTelemetry['phaseLabel'];
  cloudLabel: SkyTelemetry['cloudLabel'];
  seasonLabel: SkyTelemetry['seasonLabel'];
  isNight: boolean;
  isRunning: boolean;
  isRagdoll: boolean;
  isClimbingTree: boolean;
  isFainted: boolean;
  faintSecondsLeft: number;
  soundEnabled: boolean;
  surface: SurfaceType;
  currentPlanet: 'main' | 'ember';
  ageText: string;
  lifeStageLabel: string;
  growthScale: number;
  stats: CatStats;
  heldItem: HeldItemState | null;
  interactPrompt: InteractPrompt | null;
  houseUI: HouseUIState | null;
  playgroundUI: PlaygroundUIState;
  friends: FriendEntry[];
  nearbyPlayers: Array<{ playerId: string; name: string; primaryColor: string }>;
  chatMessages: ChatMessage[];
  lastSavedAt: number | null;
  nearbyUnicorn?: UnicornHudInfo | null;
  ridingUnicorn?: { id: string; name: string; gender: 'male' | 'female' } | null;
}

export interface HouseUIState {
  houseId: number;
  houseName: string;
  keyName: string;
  isInside: boolean;
  ownsKey: boolean;
  keyTakenByOther: boolean;
  nearDoor: {
    door: 'front' | 'left' | 'right';
    isOpen: boolean;
    isLocked: boolean;
    canToggle: boolean;
    actionLabel: string;
  } | null;
  canToggleLock: boolean;
  frontLocked: boolean;
  nearKeyHook: boolean;
}

interface TreeCollider {
  id: number;
  dir: THREE.Vector3;
  baseRadius: number;
  trunkRadius: number;
  trunkHeight: number;
  summerFruitKind: FruitKind;
  winterFruitKind: FruitKind;
  fruitKind: FruitKind;
  summerFruitGroup: THREE.Group;
  winterFruitGroup: THREE.Group;
  fruitGroup: THREE.Group;
  fruitReadyAtMs: number;
}

interface CanopyLobeBaseData {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  hueShift: number;
  lobeIdx: number;
  dropPhase: number;
}

interface FallingLeafState {
  offsetX: number;
  offsetZ: number;
  height: number;
  speedDown: number;
  swayPhase: number;
  swayAmp: number;
  rotSpeedX: number;
  rotSpeedY: number;
  rotSpeedZ: number;
  scale: number;
}

interface PotatoPlantEntity {
  id: number;
  dir: THREE.Vector3;
  baseRadius: number;
  plantGroup: THREE.Group;
  tuberGroup: THREE.Group;
  readyAtMs: number;
}

interface DroppedWorldEntity {
  data: DroppedItemState;
  group: THREE.Group;
}

interface ClimbSequenceState {
  phase: 'approach' | 'climb_up' | 'bite' | 'climb_down';
  treeIdx: number;
  approachDir: THREE.Vector3;
  trunkInwardDir: THREE.Vector3;
  progress: number;
  climbPhase: number;
  timer: number;
  pluckedSent: boolean;
}

interface RockCollider {
  dir: THREE.Vector3;
  worldCenter: THREE.Vector3;
  radius: number;
}

interface TrampolineCollider {
  dir: THREE.Vector3;
  baseRadius: number;
  surfaceRadius: number;
  radius: number;
  heightOffset: number;
  matMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  deflection: number;
  deflectionVel: number;
  rimShake: number;
  rimShakeVel: number;
}

interface TowerCollider {
  dir: THREE.Vector3;
  baseRadius: number;
  pillarRadius: number;
  height: number;
  platformRadius: number;
  platformThickness: number;
}

interface YarnEntity {
  id: number;
  radius: number;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  quat: THREE.Quaternion;
  dirtyTimer: number;
}

interface SeesawEntity {
  id: number;
  dir: THREE.Vector3;
  yaw: number;
  baseRadius: number;
  beamHalfLength: number;
  pivotHeight: number;
  basePos: THREE.Vector3;
  quat: THREE.Quaternion;
  invQuat: THREE.Quaternion;
  sideAWorld: THREE.Vector3;
  sideBWorld: THREE.Vector3;
  model: SeesawBuildResult;
  state: SeesawNetState;
  displayAngle: number;
  displayAngVel: number;
  displayRockPhase: number;
  lastLocalRockMs: number;
  hasServerState?: boolean;
}

interface SwingEntity {
  id: number;
  dir: THREE.Vector3;
  yaw: number;
  baseRadius: number;
  width: number;
  levelHeights: [number, number, number];
  basePos: THREE.Vector3;
  quat: THREE.Quaternion;
  invQuat: THREE.Quaternion;
  model: SwingBuildResult;
  state: SwingNetState;
  displayAngles: number[];
  displayAngVels: number[];
  hasServerState?: boolean;
}

interface SlideLUT {
  samples: number;
  length: number;
  pts: Float32Array;   // (x, y, z) * (samples + 1)
  tans: Float32Array;  // (tx, ty, tz) * (samples + 1)
  ups: Float32Array;   // (ux, uy, uz) * (samples + 1)
}

interface SlideTowerEntity {
  id: number;
  dir: THREE.Vector3;
  yaw: number;
  baseRadius: number;
  platformHeight: number;
  platformSize: number;
  basePos: THREE.Vector3;
  quat: THREE.Quaternion;
  invQuat: THREE.Quaternion;
  model: SlideTowerBuildResult;
  slideEntryWorld: [THREE.Vector3, THREE.Vector3];
  slideLuts: [SlideLUT, SlideLUT];
}

interface ShipEntity {
  id: number;
  baseRadius: number;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  invQuat: THREE.Quaternion;
  vel: THREE.Vector3;
  prevPos: THREE.Vector3;
  prevQuat: THREE.Quaternion;
  invPrevQuat: THREE.Quaternion;
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  seats: Array<string | null>;
  thrustUp: boolean;
  thrustDown: boolean;
  isInSpace: boolean;
  bankPitch: number;
  bankRoll: number;
  yokeAngle: number;
  model: ShipBuildResult;
}

interface HouseEntity {
  data: PlanetHouseData;
  dir: THREE.Vector3;
  basePos: THREE.Vector3;
  baseRadius: number;
  quat: THREE.Quaternion;
  invQuat: THREE.Quaternion;
  state: HouseDoorNetState;
  model: BuiltHouseModel;
  frontAngle: number;
  leftAngle: number;
  rightAngle: number;
  boltX: number;
}

interface RemotePlayerEntity {
  playerId: string;
  rig: CatRig;
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  currentPos: THREE.Vector3;
  currentQuat: THREE.Quaternion;
  vel: THREE.Vector3;
  speed: number;
  isGrounded: boolean;
  isRunning: boolean;
  isRagdoll: boolean;
  isClimbingTree: boolean;
  isFainted: boolean;
  isSitting: boolean;
  isSliding: boolean;
  climbPhase: number;
  emote: EmoteType | null;
  emoteTimeLeft: number;
  surface: SurfaceType;
  heldItem: HeldItemState | null;
  stats?: CatStats;
  lastServerTime: number;
}

const DEFAULT_STATS: CatStats = {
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

const FRUIT_NAMES: Record<FruitKind, string> = {
  cherry: 'Cerezas',
  peach: 'Durazno',
  plum: 'Ciruela',
  orange: 'Naranja',
  lemon: 'Limón',
};

const SPRING_FRUIT_KINDS: FruitKind[] = ['cherry', 'peach', 'plum'];
const WINTER_CITRUS_KINDS: FruitKind[] = ['orange', 'lemon'];

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class PlanetGameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly onToast: (msg: string) => void;

  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sky: RealisticSkyAndClouds;
  private readonly audio = new PlanetAudioEngine();
  private readonly multiplayer: MultiplayerClient;

  private readonly maxAnisotropy: number;
  private readonly contactShadowTex: THREE.CanvasTexture;

  // World colliders & dynamic entities
  private readonly treeColliders: TreeCollider[] = [];
  private readonly potatoPlants: PotatoPlantEntity[] = [];
  private readonly droppedWorldItems = new Map<string, DroppedWorldEntity>();
  private readonly rockColliders: RockCollider[] = [];
  private readonly trampolineColliders: TrampolineCollider[] = [];
  private readonly towerColliders: TowerCollider[] = [];
  private readonly seesawEntities = new Map<number, SeesawEntity>();
  private readonly swingEntities = new Map<number, SwingEntity>();
  private readonly slideTowerEntities: SlideTowerEntity[] = [];
  private readonly shipEntities = new Map<number, ShipEntity>();
  private shipMetalPbr: PlaygroundPBRSet | null = null;
  private shipDeckPbr: PlaygroundPBRSet | null = null;
  private shipSeatPbr: PlaygroundPBRSet | null = null;
  private readonly houseEntities = new Map<number, HouseEntity>();
  private houseTextures: HouseSharedTextures | null = null;
  private rockTextures: TerrainTextureSet | null = null;
  private ownedHouseKeys = new Set<number>();
  private currentIndoorHouseId: number | null = null;
  private indoorAudioFactor = 0;
  private houseUI: HouseUIState | null = null;
  private lastHouseUISig = '';
  private lastHouseDoorSfxMs = 0;
  private readonly _houseTmpA = new THREE.Vector3();
  private readonly _houseTmpB = new THREE.Vector3();
  private readonly _houseTmpC = new THREE.Vector3();
  private readonly _housePrevWorldPos = new THREE.Vector3();
  private readonly yarnEntities = new Map<number, YarnEntity>();
  private readonly remotePlayers = new Map<string, RemotePlayerEntity>();

  // Seasonal terrain, foliage, falling leaves & winter rain state
  private planetGeo: THREE.SphereGeometry | null = null;
  private baseTerrainColors: Float32Array | null = null;
  private terrainUnitDirs: Float32Array | null = null;
  private terrainSurfaceMask: Uint8Array | null = null;
  private lastTerrainYellow = -1;
  private lastTerrainYear = -1;
  private lastTerrainRain = -1;
  // Second giant planet "Solis" (3× radius, warmer climate, closer to Sun, 2-month orbit)
  private readonly planet2Center = new THREE.Vector3(PLANET2_CENTER.x, PLANET2_CENTER.y, PLANET2_CENTER.z);
  private readonly _zeroVec = new THREE.Vector3(0, 0, 0);
  private activePlanet: 'main' | 'ember' = 'main';
  private planet2Group: THREE.Group | null = null;
  private planet2CloudMat: THREE.ShaderMaterial | null = null;
  private planet2AtmoInnerMat: THREE.ShaderMaterial | null = null;
  private planet2AtmoOuterMat: THREE.ShaderMaterial | null = null;
  private solisDustPoints: THREE.Points | null = null;
  private solisDustMat: THREE.ShaderMaterial | null = null;
  private solisDustCellKey = '';
  private solisDustActiveCount = 0;
  private solisDustAnchors: Float32Array | null = null; // (ax,ay,az) fixed on Solis
  private solisDustTangents: Float32Array | null = null; // (tx,ty,tz) Solis local wind axis
  private solisDustCross: Float32Array | null = null;    // (sx,sy,sz) cross-tangent swirl axis
  private solisDustNormals: Float32Array | null = null;  // (nx,ny,nz) Solis radial up at anchor
  private solisDustMeta: Float32Array | null = null;     // (phase, speed, baseAlpha, driftAmp)
  private solisKickPoints: THREE.Points | null = null;
  private solisKickMat: THREE.ShaderMaterial | null = null;
  private solisKickVel: Float32Array | null = null;
  private solisKickAge: Float32Array | null = null;
  private solisKickMaxAge: Float32Array | null = null;
  private solisKickBaseSize: Float32Array | null = null;
  // Persistent living unicorn herd on Solis
  private unicornEntities = new Map<string, {
    id: string;
    state: UnicornNetState;
    rig: UnicornRig;
    currentDir: THREE.Vector3;
    targetDir: THREE.Vector3;
    currentYaw: number;
    targetYaw: number;
    currentSpeed: number;
    hasInitPos: boolean;
  }>();
  private nearbyUnicorn: UnicornHudInfo | null = null;
  private activeUnicornRideId: string | null = null;
  private unicornRideSpeed = 0;
  private lastUnicornRideSendMs = 0;
  private lastUnicornHudPushMs = 0;
  private solisKickPeakAlpha: Float32Array | null = null;
  private solisKickCursor = 0;
  private solisKickEmitAccum = 0;
  private solisStrideSide = 1;
  private canopyInst: THREE.InstancedMesh | null = null;
  private canopyLobeData: CanopyLobeBaseData[] = [];
  private lastTreeBare = -1;
  private lastTreeAutumn = -1;
  private lastTreeHeat = -1;
  private lastUseWinterCitrus = false;
  private lastPotatoesActive = true;

  private fallingLeafInst: THREE.InstancedMesh | null = null;
  private fallingLeafStates: FallingLeafState[] = [];
  private rainLines: THREE.LineSegments | null = null;
  private rainPosAttr: THREE.BufferAttribute | null = null;
  private rainDropSeeds: Array<{ ox: number; oz: number; h: number; speed: number; len: number }> = [];
  private readonly _leafDummy = new THREE.Object3D();
  private readonly _seasonColA = new THREE.Color();
  private readonly _seasonColB = new THREE.Color();
  private readonly _seasonColC = new THREE.Color();
  private readonly _terrainYellowCol = new THREE.Color('#c2a552');
  private readonly _terrainWinterTint = new THREE.Color('#7a8286');
  private readonly _tangentX = new THREE.Vector3();
  private readonly _tangentZ = new THREE.Vector3();

  // Local player physics state (spherical coordinates via parallel transport!)
  private localRig: CatRig | null = null;
  private readonly playerPos = new THREE.Vector3(0, PLANET_RADIUS + 2, 0);
  private readonly playerUp = new THREE.Vector3(0, 1, 0);
  private readonly playerForward = new THREE.Vector3(0, 0, 1);
  private readonly playerVel = new THREE.Vector3(0, 0, 0);
  private isGrounded = true;
  private isRunning = false;
  private isRagdoll = false;
  private currentEmote: EmoteType | null = null;
  private emoteTimeLeft = 0;
  private currentSurface: SurfaceType = 'dirt';
  private lastContactWasTrampoline = false;
  private activeTrampolineIdx: number | null = null;
  private wasGroundedPrev = true;
  private coyoteTimeLeft = 0;
  private exhaustedFromRun = false;

  // Foraging, climbing, combat, stamina & growth state
  private selfStats: CatStats = { ...DEFAULT_STATS };
  private heldItem: HeldItemState | null = null;
  private interactPrompt: InteractPrompt | null = null;
  private climbState: ClimbSequenceState | null = null;
  private biteAnimTimer = 0;
  private faintTimeLeft = 0;
  private lastScratchLocalMs = 0;
  private ragdollRecoverTimer = 0;

  // Playground riding, sliding & contextual proximity state
  private activeSeesawRide: { id: number; side: 'A' | 'B'; seatIdx: number } | null = null;
  private activeSwingRide: { id: number; level: 0 | 1 | 2; seatIdx: number } | null = null;
  private swingPumpHeld = false;
  private lastLocalSwingPumpMs = 0;
  private activeSlideRide: { towerId: number; slideIdx: 0 | 1; distAlong: number; speed: number } | null = null;
  private nearbySeesaw: { id: number; side: 'A' | 'B' } | null = null;
  private nearbySwing: { id: number; availableLevels: Array<0 | 1 | 2> } | null = null;
  private nearbySlide: { towerId: number; slideIdx: 0 | 1; kind: 'curved' | 'straight' } | null = null;
  private isOnSlideDeck = false;

  // Open-top 7-seat hover-ship state
  private activeShipRide: { id: number; seatIdx: number; isDriver: boolean } | null = null;
  private nearbyShip: {
    id: number;
    closestPassengerSeat: number | null;
    driverAvailable: boolean;
    availableSeats: Array<{
      seatIdx: number;
      isDriver: boolean;
      isClosest: boolean;
      label: string;
    }>;
  } | null = null;
  private lastNearbyShipSig = '';
  private shipPromptsVisible = false;
  private readonly onShipSeatPrompts?: (prompts: ShipSeatScreenPrompt[]) => void;
  private standingOnShipId: number | null = null;
  private shipThrustUp = false;
  private shipThrustDown = false;
  private lastShipNetSendMs = 0;
  private lastRosterRequestMs = 0;
  private lastPeriodicRosterMs = 0;
  private statsDirty = false;
  private lastStatsSyncMs = 0;
  private lastGrowthCheckMs = 0;
  private prevRadialForClimb = PLANET_RADIUS;

  // Camera state relative to spherical local frame
  private readonly camForwardBasis = new THREE.Vector3(0, 0, 1);
  private camPitch = 0.34;
  private camDist = 9.5;
  private camCurrentPos = new THREE.Vector3(0, PLANET_RADIUS + 10, -10);
  private camLookTarget = new THREE.Vector3(0, PLANET_RADIUS + 1, 0);
  private isDraggingCamera = false;
  private dragLastX = 0;
  private dragLastY = 0;
  private pendingCamYaw = 0;
  private pendingCamPitch = 0;
  // Crisp real-time frame delta & playground feel state
  private lastTickNowMs = 0;
  private readonly slideSmoothQuat = new THREE.Quaternion();
  private slideHasQuat = false;
  private slideBankRoll = 0;
  private slideEntryBlend = 1;
  private readonly slideEntryStartPos = new THREE.Vector3();
  private readonly slidePrevTan = new THREE.Vector3();
  private readonly swingPivotWorldTmp = new THREE.Vector3();
  private lastSwingKeyPumpMs = 0;
  private lastSeesawKeyRockMs = 0;
  // Deep-space zero-gravity ship reference frame (stays frozen when outside both atmospheres)
  private readonly spaceRefUp = new THREE.Vector3(0, 1, 0);
  private shipWasInSpace = false;
  private readonly _shipTmpA = new THREE.Vector3();
  private readonly _shipTmpB = new THREE.Vector3();
  private readonly _shipTmpC = new THREE.Vector3();

  // Input state
  private readonly keys = new Set<string>();
  private joystickX = 0;
  private joystickY = 0;

  // Network & world clock sync
  private connected = false;
  private worldClock: WorldClockState = {
    serverStartEpochMs: Date.now(),
    dayCycleSeconds: 480,
    initialTimeOffsetSec: 105,
  };
  private serverTimeOffsetMs = 0;
  private friends: FriendEntry[] = [];
  private chatMessages: ChatMessage[] = [];
  private lastSavedAt: number | null = null;
  private localRecordFromServer = false;
  private localGenderChosenOffline = false;
  private localRenamedOffline = false;
  private lastLocalSaveMs = 0;
  private lastNetSendMs = 0;
  private lastHudEmitMs = 0;
  private lastAutoSaveMs = 0;
  private lastTelemetry: SkyTelemetry = {
    phaseLabel: 'Día',
    cloudLabel: 'Parcial',
    seasonId: 'spring',
    seasonLabel: 'Primavera',
    yearIndex: 0,
    isNight: false,
    sunAltitude: 0.6,
    cloudDensityAtSun: 0.2,
    heatFactor: 0,
    yellowingFactor: 0,
    bareFactor: 0,
    autumnColorFactor: 0,
    fallingLeafRate: 0,
    rainFactor: 0,
    windFactor: 0.16,
    useWinterCitrus: false,
    potatoesActive: true,
    sunPos: new THREE.Vector3(0, 2600, 0),
    moonPos: new THREE.Vector3(0, -1480, 0),
    sunDir: new THREE.Vector3(0, 1, 0),
    moonDir: new THREE.Vector3(0, -1, 0),
  };

  // Lifecycle & loop
  private readonly clock = new THREE.Clock();
  private totalElapsed = 0;
  private frameId = 0;
  private disposed = false;

  // Pre-allocated scratch math helpers (zero GC in render loop!)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();
  private readonly _v4 = new THREE.Vector3();
  private readonly _v5 = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _moveDir = new THREE.Vector3();
  private readonly _q1 = new THREE.Quaternion();
  private readonly _q2 = new THREE.Quaternion();
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _worldUpConst = new THREE.Vector3(0, 1, 0);
  private readonly _prevPlayerPos = new THREE.Vector3();
  private readonly _prevLocalPt = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onToast: (msg: string) => void,
    onShipSeatPrompts?: (prompts: ShipSeatScreenPrompt[]) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onToast = onToast;
    this.onShipSeatPrompts = onShipSeatPrompts;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcadbe9);
    this.scene.fog = new THREE.FogExp2(0xcadbe9, 0.0032);

    // Richer procedural studio environment for crisp reflections on ships, water, playground & eyes
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.34;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 9000);

    this.contactShadowTex = createContactShadowTexture();

    // Build realistic atmospheric sky, Sun, Moon, clouds & dynamic lighting
    this.sky = new RealisticSkyAndClouds(this.isSoftwareGl);
    this.scene.add(this.sky.group);

    // Build the entire spherical planet, second giant planet Solis, props & seasonal weather particles
    this.buildPlanetTerrain();
    this.buildSecondPlanetSolis();
    this.buildPlanetProps();
    this.buildSeasonalWeatherEffects();
    // Seed offline founding unicorn herd on Solis immediately (replaced cleanly by server state when online!)
    this.handleUnicornsSync(createFoundingUnicorns(Date.now()));

    // Set initial camera framing above North Pole meadow while connecting
    const initR = getPlanetSurfaceRadius(0, 1, 0);
    this.playerPos.set(0, initR, 0);
    this.camCurrentPos.set(0, initR + 5.5, -10.5);
    this.camLookTarget.set(0, initR + 1.2, 0);
    this.camera.up.set(0, 1, 0);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camLookTarget);

    // Pre-warm shaders once on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Wire single-server real-time multiplayer
    this.multiplayer = new MultiplayerClient({
      onWelcome: (data) => this.handleWelcome(data),
      onPlayerJoined: (p) => this.handlePlayerJoined(p),
      onPlayerMoved: (p) => this.handlePlayerMoved(p),
      onPlayerLeft: (id) => this.handlePlayerLeft(id),
      onPlayerRoster: (players) => this.handlePlayerRoster(players),
      onPlayerGenderUpdated: (id, dna) => this.handlePlayerGenderUpdated(id, dna),
      onPlayerRenamed: (id, name) => this.handlePlayerRenamed(id, name),
      onPlayerHeldChanged: (id, item) => this.handlePlayerHeldChanged(id, item),
      onPlayerStatsUpdated: (stats) => this.handlePlayerStatsUpdated(stats),
      onCombatSwung: (payload) => this.handleCombatSwung(payload),
      onCombatHit: (payload) => this.handleCombatHit(payload),
      onFruitPlucked: (treeId, readyAtMs) => this.handleFruitPlucked(treeId, readyAtMs),
      onPotatoPicked: (plantId, readyAtMs) => this.handlePotatoPicked(plantId, readyAtMs),
      onItemDropped: (item) => this.handleItemDropped(item),
      onItemRemoved: (itemId) => this.handleItemRemoved(itemId),
      onPlayerMeowed: (id, pos, voice, gender, seed) => this.handlePlayerMeowed(id, pos, voice, gender, seed),
      onChatMessage: (msg) => this.handleChatMessage(msg),
      onYarnUpdated: (ball) => this.handleYarnUpdated(ball),
      onSeesawUpdated: (ss) => this.handleSeesawUpdated(ss),
      onSwingUpdated: (sw) => this.handleSwingUpdated(sw),
      onPlaygroundSeatResult: (res) => this.handlePlaygroundSeatResult(res),
      onShipUpdated: (sh) => this.handleShipUpdated(sh),
      onShipSeatResult: (res) => this.handleShipSeatResult(res),
      onHouseUpdated: (hs) => this.handleHouseUpdated(hs),
      onHouseKeysUpdated: (keys) => this.handleHouseKeysUpdated(keys),
      onUnicornsSync: (list) => this.handleUnicornsSync(list),
      onUnicornBorn: (payload) => this.handleUnicornBorn(payload),
      onUnicornVoice: (id, kind) => this.handleUnicornVoice(id, kind),
      onUnicornMountResult: (payload) => this.handleUnicornMountResult(payload),
      onFriendList: (friends) => {
        this.friends = this.mergeFriendLists(this.friends, friends);
        saveFriendsBackup(this.multiplayer.playerId, this.friends);
        this.emitHudSnapshot(true);
      },
      onTeleportTarget: (payload) => this.handleTeleportTarget(payload),
      onConnectionChange: (isConn) => {
        this.connected = isConn;
        this.emitHudSnapshot(true);
      },
      onSessionReplaced: () => {
        this.onToast(
          'Abriste este mismo gato en otra pestaña. Usa otro navegador o ventana incógnito para ver dos gatos a la vez.',
        );
      },
    });

    // Spawn local permanent cat IMMEDIATELY from localStorage cache (or generate one locally)
    // so the cat, customization modal, and all HUD controls appear on frame 0 even offline!
    const cached = loadLocalPlayerRecord(this.multiplayer.playerId);
    const backupStats = loadStatsBackup(this.multiplayer.playerId);
    const backupFriends = loadFriendsBackup(this.multiplayer.playerId);
    const backupKeys = loadHouseKeysBackup(this.multiplayer.playerId);
    this.ownedHouseKeys = new Set(backupKeys);
    this.friends = backupFriends;
    if (cached) {
      this.localRecordFromServer = cached.fromServer;
      const rec = cached.record;
      const cStats = rec.stats ? { ...DEFAULT_STATS, ...rec.stats } : { ...DEFAULT_STATS };
      this.selfStats = {
        ...cStats,
        energy: Number.isFinite(cStats.energy) ? Math.max(0, Math.min(100, cStats.energy)) : 100,
        strength: Math.max(cStats.strength || 10, Number(backupStats?.strength || 10)),
        staminaAdaptation: Math.max(cStats.staminaAdaptation || 0, Number(backupStats?.staminaAdaptation || 0)),
        solisAdaptation: Math.max(cStats.solisAdaptation || 0, Number(backupStats?.solisAdaptation || 0)),
        resistance: Math.max(cStats.resistance || 0, Number(backupStats?.resistance || 0)),
        distanceRunM: Math.max(cStats.distanceRunM || 0, Number(backupStats?.distanceRunM || 0)),
        jumpsCount: Math.max(cStats.jumpsCount || 0, Math.floor(Number(backupStats?.jumpsCount || 0))),
        hillClimbM: Math.max(cStats.hillClimbM || 0, Number(backupStats?.hillClimbM || 0)),
        fightsCount: Math.max(cStats.fightsCount || 0, Math.floor(Number(backupStats?.fightsCount || 0))),
      };
      this.heldItem = rec.heldItem ?? null;
      this.lastSavedAt = rec.lastSeen || Date.now();
      this.spawnLocalCatFromRecord(rec, true);
    } else {
      const localDna = generateLocalCatDNA(this.multiplayer.playerId);
      const localRecord: SavedPlayerRecord = {
        playerId: this.multiplayer.playerId,
        dna: localDna,
        position: { x: 0, y: initR, z: 0 },
        quaternion: { x: 0, y: 0, z: 0, w: 1 },
        friends: backupFriends,
        stats: {
          ...DEFAULT_STATS,
          ...(backupStats || {}),
        },
        heldItem: null,
        lastSeen: Date.now(),
      };
      this.selfStats = localRecord.stats ? { ...DEFAULT_STATS, ...localRecord.stats } : { ...DEFAULT_STATS };
      this.lastSavedAt = localRecord.lastSeen;
      this.localRecordFromServer = false;
      this.spawnLocalCatFromRecord(localRecord, true);
      saveLocalPlayerRecord(this.multiplayer.playerId, localRecord, false);
    }

    // Push initial HUD snapshot synchronously so UI & controls render immediately
    this.emitHudSnapshot(true);

    // Connect multiplayer in the background without blocking startup
    this.multiplayer.connect();

    this.bindEvents();
    this.tick();
  }

  private spawnLocalCatFromRecord(rec: SavedPlayerRecord, snapCamera: boolean): void {
    if (this.localRig) {
      this.scene.remove(this.localRig.root);
      disposeCatRig(this.localRig);
    }
    this.localRig = buildUniqueCatRig(rec.dna, this.contactShadowTex, this.maxAnisotropy, true);
    this.localRig.animState.growthScale = computeCatGrowthScale(
      rec.dna.bornAt,
      rec.dna.isBabyStart,
      Date.now() + this.serverTimeOffsetMs,
      this.selfStats.strength,
    );
    setCatHeldItem(this.localRig, this.heldItem);
    this.scene.add(this.localRig.root);

    this.playerPos.set(rec.position.x, rec.position.y, rec.position.z);
    if (this.playerPos.lengthSq() < 1) {
      this.playerPos.set(0, getPlanetSurfaceRadius(0, 1, 0), 0);
    }
    this.activePlanet = this.detectActivePlanet(this.playerPos);
    const spawnCenter = this.getActiveCenter(this._v1);
    this.playerUp.copy(this.playerPos).sub(spawnCenter).normalize();
    const minSurf = this.getActiveSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
    if (this.playerPos.distanceTo(spawnCenter) < minSurf) {
      this.playerPos.copy(spawnCenter).addScaledVector(this.playerUp, minSurf);
    }
    this.prevRadialForClimb = this.playerPos.distanceTo(spawnCenter);

    const savedQ = new THREE.Quaternion(
      rec.quaternion.x,
      rec.quaternion.y,
      rec.quaternion.z,
      rec.quaternion.w,
    );
    this.playerForward.set(0, 0, 1).applyQuaternion(savedQ);
    this.reorthogonalizeTangent(this.playerForward, this.playerUp);
    this.camForwardBasis.copy(this.playerForward);

    this.buildOrientationFromUpForward(this._q1, this.playerUp, this.playerForward);
    this.localRig.root.position.copy(this.playerPos);
    this.localRig.root.quaternion.copy(this._q1);

    if (snapCamera) {
      this.camCurrentPos
        .copy(this.playerPos)
        .addScaledVector(this.playerUp, 4.2)
        .addScaledVector(this.camForwardBasis, -this.camDist);
      this.camLookTarget.copy(this.playerPos).addScaledVector(this.playerUp, 1.3);
      this.camera.up.copy(this.playerUp);
      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camLookTarget);
    }
  }

  private persistLocalRecord(fromServer = this.localRecordFromServer): void {
    if (!this.localRig) return;
    const q = this.localRig.root.quaternion;
    const now = Date.now();
    this.lastSavedAt = now;
    const record: SavedPlayerRecord = {
      playerId: this.multiplayer.playerId,
      dna: { ...this.localRig.dna },
      position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      quaternion: { x: q.x, y: q.y, z: q.z, w: q.w },
      friends: this.friends,
      stats: { ...this.selfStats },
      heldItem: this.heldItem,
      houseKeys: Array.from(this.ownedHouseKeys),
      lastSeen: now,
    };
    saveLocalPlayerRecord(this.multiplayer.playerId, record, fromServer);
    saveStatsBackup(this.multiplayer.playerId, this.selfStats);
    saveFriendsBackup(this.multiplayer.playerId, this.friends);
    saveHouseKeysBackup(this.multiplayer.playerId, Array.from(this.ownedHouseKeys));
  }

  private buildPlanetTerrain(): void {
    const texSet = createRealisticTerrainTextures(this.maxAnisotropy);

    // Smooth high-resolution sphere with vertex colors blended for earth, moss, rose petals & stone
    const geo = new THREE.SphereGeometry(PLANET_RADIUS, 144, 108);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const baseColors = new Float32Array(pos.count * 3);
    const unitDirs = new Float32Array(pos.count * 3);
    const surfaceMask = new Uint8Array(pos.count);

    const colDirt = new THREE.Color('#8a684d');      // Rich warm earth / soil
    const colDarkLoam = new THREE.Color('#6b503b');  // Fertile damp loam
    const colGrass = new THREE.Color('#697a4f');     // Natural olive/mossy meadow grass
    const colPetalTint = new THREE.Color('#a88685'); // Subtle natural fallen cherry blossom soil tint near meadow
    const colRock = new THREE.Color('#7f7b76');      // Weathered stone/slate on steep ridges
    const colPondBed = new THREE.Color('#4a3c35');   // Wet silt pond bed
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;

      unitDirs[i * 3] = nx;
      unitDirs[i * 3 + 1] = ny;
      unitDirs[i * 3 + 2] = nz;

      const elev = getPlanetElevation(nx, ny, nz);
      const finalR = PLANET_RADIUS + elev;
      pos.setXYZ(i, nx * finalR, ny * finalR, nz * finalR);

      const nrm = getPlanetTerrainNormal(nx, ny, nz);
      const slopeDot = nrm.x * nx + nrm.y * ny + nrm.z * nz;
      const surface = getSurfaceTypeAt(nx, ny, nz);

      // Base organic soil variation
      const soilMix = 0.5 + 0.5 * Math.sin(nx * 19.0 + ny * 13.0) * Math.cos(nz * 17.0 - nx * 8.0);
      tmpCol.copy(colDirt).lerp(colDarkLoam, soilMix * 0.45);

      if (surface === 'grass') {
        const gStrength = 0.55 + 0.35 * Math.sin(nx * 24.0 - nz * 19.0);
        tmpCol.lerp(colGrass, gStrength);
        surfaceMask[i] = 1;
      } else if (surface === 'rock' || slopeDot < 0.90) {
        const rockFactor = Math.max(0, Math.min(1, (0.94 - slopeDot) * 9.0 + (elev > 7.5 ? (elev - 7.5) * 0.14 : 0)));
        tmpCol.lerp(colRock, rockFactor);
        surfaceMask[i] = 0;
      } else if (surface === 'water') {
        tmpCol.copy(colPondBed);
        surfaceMask[i] = 0;
      } else {
        surfaceMask[i] = 2;
      }

      // Subtle nostalgic fallen cherry petal warmth in the North Pole meadow
      if (ny > 0.88 && surface !== 'water' && surface !== 'rock') {
        const petalPatch = 0.5 + 0.5 * Math.sin(nx * 32 + nz * 27);
        tmpCol.lerp(colPetalTint, (ny - 0.88) * 2.2 * petalPatch * 0.45);
      }

      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
      baseColors[i * 3] = tmpCol.r;
      baseColors[i * 3 + 1] = tmpCol.g;
      baseColors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    this.planetGeo = geo;
    this.baseTerrainColors = baseColors;
    this.terrainUnitDirs = unitDirs;
    this.terrainSurfaceMask = surfaceMask;

    const mat = new THREE.MeshStandardMaterial({
      map: texSet.albedoMap,
      normalMap: texSet.normalMap,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: texSet.roughnessMap,
      roughness: 0.90,
      metalness: 0.03,
      envMapIntensity: 0.56,
      vertexColors: true,
    });

    const planetMesh = new THREE.Mesh(geo, mat);
    planetMesh.receiveShadow = true;
    this.scene.add(planetMesh);
  }

  // --- Dual-Planet Helpers (Planeta Gatuno <-> Solis) ---
  private detectActivePlanet(worldPos: THREE.Vector3, currentPlanet?: 'main' | 'ember'): 'main' | 'ember' {
    const mainAlt = worldPos.length() - PLANET_RADIUS;
    const p2Alt = worldPos.distanceTo(this.planet2Center) - PLANET2_RADIUS;
    // Small hysteresis prevents flickering when cruising near the boundary in space
    const threshold = currentPlanet === 'ember' ? 460 : 420;
    return p2Alt < mainAlt && p2Alt < threshold ? 'ember' : 'main';
  }

  private syncActivePlanet(showToast: boolean): void {
    const ridingEnt = this.activeShipRide ? this.shipEntities.get(this.activeShipRide.id) : null;
    if (ridingEnt && ridingEnt.isInSpace) {
      // Never rotate the player frame mid-flight between planets in deep space
      return;
    }
    const prev = this.activePlanet;
    const next = this.detectActivePlanet(this.playerPos, prev);
    if (prev !== next) {
      this.activePlanet = next;
      const center = next === 'ember' ? this.planet2Center : this._zeroVec;
      this.activeTrampolineIdx = null;
      this.coyoteTimeLeft = 0;
      this.lastContactWasTrampoline = false;
      this.prevRadialForClimb = this.playerPos.distanceTo(center);
      const prevUp = this._v4.copy(this.playerUp);
      this.playerUp.copy(this.playerPos).sub(center).normalize();
      this._q1.setFromUnitVectors(prevUp, this.playerUp);
      this.playerForward.applyQuaternion(this._q1);
      this.camForwardBasis.applyQuaternion(this._q1);
      this.reorthogonalizeTangent(this.playerForward, this.playerUp);
      this.reorthogonalizeTangent(this.camForwardBasis, this.playerUp);
      if (showToast) {
        if (next === 'ember') {
          this.onToast('Llegaste a Solis: gravedad 3× y calor intenso.');
        } else {
          this.onToast('Regresaste a Planeta Gatuno.');
        }
        this.emitHudSnapshot(true);
      }
    }
  }

  private getActiveCenter(out: THREE.Vector3): THREE.Vector3 {
    return this.activePlanet === 'ember' ? out.copy(this.planet2Center) : out.set(0, 0, 0);
  }

  private getActiveSurfaceRadius(nx: number, ny: number, nz: number): number {
    return this.activePlanet === 'ember'
      ? getPlanet2SurfaceRadius(nx, ny, nz)
      : getPlanetSurfaceRadius(nx, ny, nz);
  }

  private getActiveTerrainNormal(nx: number, ny: number, nz: number): Vec3Tuple {
    return this.activePlanet === 'ember'
      ? getPlanet2TerrainNormal(nx, ny, nz)
      : getPlanetTerrainNormal(nx, ny, nz);
  }

  private buildSecondPlanetSolis(): void {
    const group = new THREE.Group();
    group.position.copy(this.planet2Center);
    this.planet2Group = group;

    // Match exact real-world texel scale of Planeta Gatuno (28 × 3 = 84 on 3× radius Solis!)
    const texSet = createRealisticTerrainTextures(this.maxAnisotropy);
    texSet.albedoMap.repeat.set(84, 84);
    texSet.normalMap.repeat.set(84, 84);
    texSet.roughnessMap.repeat.set(84, 84);

    const geo = new THREE.SphereGeometry(PLANET2_RADIUS, 128, 96);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const colDarkEarth = new THREE.Color('#5a3d2a');   // Rich darker warm soil
    const colDeepLoam = new THREE.Color('#3f2a1d');    // Deep roasted earth
    const colOchreHill = new THREE.Color('#785234');   // Sun-baked ochre hilltops
    const colDryGrass = new THREE.Color('#c2a54f');    // Dry yellowed straw-grass patches
    const colDryGrassAlt = new THREE.Color('#a68b3e'); // Muted olive-yellow dry patch
    const colBasalt = new THREE.Color('#4d443c');      // Dark warm slope rock
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;

      const elev = getPlanet2Elevation(nx, ny, nz);
      const r = PLANET2_RADIUS + elev;
      pos.setXYZ(i, nx * r, ny * r, nz * r);

      const nrm = getPlanet2TerrainNormal(nx, ny, nz);
      const slopeDot = nrm.x * nx + nrm.y * ny + nrm.z * nz;
      const dryGrass = getPlanet2DryGrassFactor(nx, ny, nz);

      const soilVar = 0.5 + 0.5 * Math.sin(nx * 14.0 + ny * 11.0) * Math.cos(nz * 13.0 - nx * 7.0);
      tmpCol.copy(colDarkEarth).lerp(colDeepLoam, soilVar * 0.52);
      if (elev > 4.0) {
        tmpCol.lerp(colOchreHill, Math.min(0.76, (elev - 4.0) / 34.0));
      }
      if (dryGrass > 0.08 && slopeDot > 0.88 && elev < 26.0) {
        const gVar = 0.5 + 0.5 * Math.sin(nx * 27.0 - nz * 21.0);
        const targetGrass = tmpCol.clone().copy(colDryGrass).lerp(colDryGrassAlt, gVar * 0.5);
        tmpCol.lerp(targetGrass, dryGrass * 0.88 * Math.max(0, Math.min(1, (26.0 - elev) / 8.0)));
      }
      if (slopeDot < 0.90) {
        tmpCol.lerp(colBasalt, Math.min(0.86, (0.92 - slopeDot) * 8.0));
      }

      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: texSet.albedoMap,
      normalMap: texSet.normalMap,
      normalScale: new THREE.Vector2(1.65, 1.65),
      roughnessMap: texSet.roughnessMap,
      roughness: 0.95,
      metalness: 0.02,
      envMapIntensity: 0.52,
      vertexColors: true,
    });
    const p2Mesh = new THREE.Mesh(geo, mat);
    p2Mesh.receiveShadow = true;
    group.add(p2Mesh);

    // 2. Soft Warm Yellowish Drifting Cloud Deck around Solis
    this.planet2CloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
        uOpacity: { value: 0.55 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalDir;
        void main() {
          vNormalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform float uOpacity;
        varying vec3 vNormalDir;
        float h31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float n3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
            mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }
        float fbm(vec3 p) {
          float v = 0.0; float a = 0.55;
          for (int i = 0; i < 3; i++) { v += a * n3(p); p = p * 2.1 + vec3(7.3, 5.1, 11.2); a *= 0.48; }
          return v;
        }
        void main() {
          vec3 d = normalize(vNormalDir);
          vec3 drift = vec3(uTime * 0.015, uTime * 0.003, uTime * 0.009);
          float raw = fbm(d * 3.8 + drift);
          float a = smoothstep(0.46, 0.78, raw) * uOpacity;
          if (a < 0.015) discard;
          float lit = smoothstep(-0.22, 0.45, dot(d, normalize(uSunDir)));
          vec3 col = mix(vec3(0.40, 0.31, 0.22), vec3(0.98, 0.89, 0.62), lit);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    const p2CloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET2_RADIUS + 108, 48, 32),
      this.planet2CloudMat,
    );
    group.add(p2CloudMesh);

    // 3. Warm Golden-Amber Atmospheric Envelope (always visible from Planeta Gatuno & outer space!)
    this.planet2AtmoInnerMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
        uOpacity: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uOpacity;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - clamp(dot(normalize(vLocalDir), viewDir), 0.0, 1.0), 2.3);
          float sunDot = dot(normalize(vLocalDir), normalize(uSunDir));
          float daySide = smoothstep(-0.22, 0.36, sunDot);
          vec3 col = mix(vec3(0.32, 0.22, 0.20), vec3(1.0, 0.78, 0.42), daySide);
          float alpha = (fresnel * 0.82 + 0.05) * mix(0.28, 0.88, daySide) * uOpacity;
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const p2AtmoInner = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET2_RADIUS + 40, 64, 48),
      this.planet2AtmoInnerMat,
    );
    group.add(p2AtmoInner);

    this.planet2AtmoOuterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
        uCenter: { value: this.planet2Center.clone() },
        uPlanetRadius: { value: PLANET2_RADIUS - 1 },
        uOuterRadius: { value: PLANET2_RADIUS + 140 },
        uOpacity: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uCenter;
        uniform float uPlanetRadius;
        uniform float uOuterRadius;
        uniform float uOpacity;
        varying vec3 vWorldPos;
        void main() {
          vec3 rayDir = normalize(vWorldPos - cameraPosition);
          float tClosest = dot(uCenter - cameraPosition, rayDir);
          if (tClosest <= 0.0) discard;
          vec3 closestPt = cameraPosition + rayDir * tClosest;
          float distFromCenter = length(closestPt - uCenter);
          float h = clamp((distFromCenter - uPlanetRadius) / max(1.0, uOuterRadius - uPlanetRadius), 0.0, 1.0);
          float rimFade = pow(1.0 - h, 2.7);
          float sunDot = dot(normalize(closestPt - uCenter), normalize(uSunDir));
          float daySide = smoothstep(-0.24, 0.36, sunDot);
          vec3 col = mix(vec3(0.30, 0.20, 0.18), vec3(1.0, 0.76, 0.40), daySide);
          float alpha = rimFade * mix(0.28, 0.90, daySide) * uOpacity;
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const p2AtmoOuter = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET2_RADIUS + 140, 64, 48),
      this.planet2AtmoOuterMat,
    );
    group.add(p2AtmoOuter);

    this.scene.add(group);

    // 4. Planet-anchored independent drifting dust particles across Solis's dark-earth zones
    // (100% fixed to Solis's own world coordinates — NEVER attached to the cat or camera!)
    const maxAmbientDust = 960;
    const ambPos = new Float32Array(maxAmbientDust * 3);
    const ambSize = new Float32Array(maxAmbientDust);
    const ambAlpha = new Float32Array(maxAmbientDust);
    const ambGeo = new THREE.BufferGeometry();
    ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
    ambGeo.setAttribute('aSize', new THREE.BufferAttribute(ambSize, 1));
    ambGeo.setAttribute('aAlpha', new THREE.BufferAttribute(ambAlpha, 1));
    ambGeo.setDrawRange(0, 0);

    const dustVertexShader = /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      uniform float uFadeDistStart;
      uniform float uFadeDistEnd;
      varying float vAlpha;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float camDist = length(mvPos.xyz);
        float distFade = 1.0 - smoothstep(uFadeDistStart, uFadeDistEnd, camDist);
        vAlpha = aAlpha * distFade;
        gl_PointSize = clamp(aSize * uPixelRatio * (56.0 / max(2.8, -mvPos.z)), 1.0, 14.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `;
    const dustFragmentShader = /* glsl */ `
      uniform float uGlobalOpacity;
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float a = vAlpha * uGlobalOpacity;
        if (a <= 0.004) discard;
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = pow(max(0.0, 1.0 - d * 2.0), 1.9);
        gl_FragColor = vec4(uColor, soft * a);
      }
    `;
    const pr = this.isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 2.0);
    this.solisDustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uGlobalOpacity: { value: 0 },
        uPixelRatio: { value: pr },
        uFadeDistStart: { value: 30.0 },
        uFadeDistEnd: { value: 56.0 },
        uColor: { value: new THREE.Color(0.80, 0.65, 0.45) },
      },
      vertexShader: dustVertexShader,
      fragmentShader: dustFragmentShader,
    });
    this.solisDustAnchors = new Float32Array(maxAmbientDust * 3);
    this.solisDustTangents = new Float32Array(maxAmbientDust * 3);
    this.solisDustCross = new Float32Array(maxAmbientDust * 3);
    this.solisDustNormals = new Float32Array(maxAmbientDust * 3);
    this.solisDustMeta = new Float32Array(maxAmbientDust * 4);
    this.solisDustCellKey = '';
    this.solisDustActiveCount = 0;
    this.solisDustPoints = new THREE.Points(ambGeo, this.solisDustMat);
    this.solisDustPoints.frustumCulled = false;
    this.solisDustPoints.visible = false;
    this.scene.add(this.solisDustPoints);

    // 5. Temporary localized world-space dust kick-up emitted ONLY at the exact spot the cat runs over
    const maxKickDust = 260;
    const kickPos = new Float32Array(maxKickDust * 3);
    const kickSize = new Float32Array(maxKickDust);
    const kickAlpha = new Float32Array(maxKickDust);
    const kickGeo = new THREE.BufferGeometry();
    kickGeo.setAttribute('position', new THREE.BufferAttribute(kickPos, 3));
    kickGeo.setAttribute('aSize', new THREE.BufferAttribute(kickSize, 1));
    kickGeo.setAttribute('aAlpha', new THREE.BufferAttribute(kickAlpha, 1));
    this.solisKickMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uGlobalOpacity: { value: 1.0 },
        uPixelRatio: { value: pr },
        uFadeDistStart: { value: 38.0 },
        uFadeDistEnd: { value: 70.0 },
        uColor: { value: new THREE.Color(0.84, 0.69, 0.47) },
      },
      vertexShader: dustVertexShader,
      fragmentShader: dustFragmentShader,
    });
    this.solisKickVel = new Float32Array(maxKickDust * 3);
    this.solisKickAge = new Float32Array(maxKickDust);
    this.solisKickMaxAge = new Float32Array(maxKickDust);
    this.solisKickBaseSize = new Float32Array(maxKickDust);
    this.solisKickPeakAlpha = new Float32Array(maxKickDust);
    this.solisKickAge.fill(999);
    this.solisKickPoints = new THREE.Points(kickGeo, this.solisKickMat);
    this.solisKickPoints.frustumCulled = false;
    this.solisKickPoints.visible = false;
    this.scene.add(this.solisKickPoints);
  }

  private solisHash(x: number, y: number, z: number, n: number): number {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + n * 19.31) * 43758.5453123;
    return s - Math.floor(s);
  }

  private rebuildSolisAmbientDustCells(bcx: number, bcy: number, bcz: number): void {
    if (
      !this.solisDustPoints ||
      !this.solisDustAnchors ||
      !this.solisDustTangents ||
      !this.solisDustCross ||
      !this.solisDustNormals ||
      !this.solisDustMeta
    ) {
      return;
    }
    const cellSize = 22.0;
    const maxCount = this.solisDustAnchors.length / 3;
    const sizeAttr = this.solisDustPoints.geometry.attributes.aSize as THREE.BufferAttribute;
    const cx0 = this.planet2Center.x;
    const cy0 = this.planet2Center.y;
    const cz0 = this.planet2Center.z;

    let count = 0;
    for (let dx = -2; dx <= 2 && count < maxCount; dx++) {
      for (let dy = -2; dy <= 2 && count < maxCount; dy++) {
        for (let dz = -2; dz <= 2 && count < maxCount; dz++) {
          const cx = bcx + dx;
          const cy = bcy + dy;
          const cz = bcz + dz;
          const midLx = (cx + 0.5) * cellSize;
          const midLy = (cy + 0.5) * cellSize;
          const midLz = (cz + 0.5) * cellSize;
          const midLen = Math.hypot(midLx, midLy, midLz);
          if (midLen < 10) continue;
          const mnx = midLx / midLen;
          const mny = midLy / midLen;
          const mnz = midLz / midLen;
          const midGroundR = getPlanet2SurfaceRadius(mnx, mny, mnz);
          // Skip deep underground or high-altitude cells that don't touch Solis's surface band
          if (Math.abs(midLen - midGroundR) > cellSize * 1.45) continue;

          // Deterministically scatter ~28 fixed dust motes inside THIS planet-space cell
          for (let i = 0; i < 28 && count < maxCount; i++) {
            const r1 = this.solisHash(cx, cy, cz, i * 7 + 1);
            const r2 = this.solisHash(cx, cy, cz, i * 7 + 2);
            const r3 = this.solisHash(cx, cy, cz, i * 7 + 3);
            const r4 = this.solisHash(cx, cy, cz, i * 7 + 4);
            const r5 = this.solisHash(cx, cy, cz, i * 7 + 5);
            const r6 = this.solisHash(cx, cy, cz, i * 7 + 6);

            const lx = (cx + r1) * cellSize;
            const ly = (cy + r2) * cellSize;
            const lz = (cz + r3) * cellSize;
            const lLen = Math.hypot(lx, ly, lz);
            if (lLen < 10) continue;
            const nx = lx / lLen;
            const ny = ly / lLen;
            const nz = lz / lLen;

            // Respect dry yellowed grass patches at THAT exact terrain spot
            const dryGrass = getPlanet2DryGrassFactor(nx, ny, nz);
            const dustMask = Math.max(0, 1.0 - THREE.MathUtils.smoothstep(dryGrass, 0.34, 0.58));
            if (dustMask < 0.08) continue;

            const groundR = getPlanet2SurfaceRadius(nx, ny, nz);
            const h = 0.25 + r4 * 5.6;
            const pr = groundR + h;

            // Fixed prevailing Solis wind tangent (eastward around planetary axis + slight latitude wave)
            let tx = nz;
            let ty = 0.14 * Math.sin(nx * 3.1 + ny * 2.4);
            let tz = -nx;
            const tDotN = tx * nx + ty * ny + tz * nz;
            tx -= nx * tDotN;
            ty -= ny * tDotN;
            tz -= nz * tDotN;
            let tLen = Math.hypot(tx, ty, tz);
            if (tLen < 0.05) {
              tx = 1 - nx * nx;
              ty = -nx * ny;
              tz = -nx * nz;
              tLen = Math.hypot(tx, ty, tz) || 1;
            }
            tx /= tLen;
            ty /= tLen;
            tz /= tLen;

            // Cross-tangent perpendicular axis for gentle natural turbulence
            const sx = ny * tz - nz * ty;
            const sy = nz * tx - nx * tz;
            const sz = nx * ty - ny * tx;

            const i3 = count * 3;
            const i4 = count * 4;
            this.solisDustAnchors[i3] = cx0 + nx * pr;
            this.solisDustAnchors[i3 + 1] = cy0 + ny * pr;
            this.solisDustAnchors[i3 + 2] = cz0 + nz * pr;
            this.solisDustTangents[i3] = tx;
            this.solisDustTangents[i3 + 1] = ty;
            this.solisDustTangents[i3 + 2] = tz;
            this.solisDustCross[i3] = sx;
            this.solisDustCross[i3 + 1] = sy;
            this.solisDustCross[i3 + 2] = sz;
            this.solisDustNormals[i3] = nx;
            this.solisDustNormals[i3 + 1] = ny;
            this.solisDustNormals[i3 + 2] = nz;
            this.solisDustMeta[i4] = r5 * 18.0;            // phase / cycle offset
            this.solisDustMeta[i4 + 1] = 1.05 + r6 * 1.45;  // wind drift speed (m/s)
            this.solisDustMeta[i4 + 2] = dustMask * (0.28 + r5 * 0.28); // peak alpha
            this.solisDustMeta[i4 + 3] = 7.5 + r4 * 4.5;    // local drift radius (m)
            sizeAttr.setX(count, 1.5 + r6 * 2.5);
            count++;
          }
        }
      }
    }
    this.solisDustActiveCount = count;
    this.solisDustPoints.geometry.setDrawRange(0, count);
    sizeAttr.needsUpdate = true;
  }

  private emitSolisKickPuff(worldPos: THREE.Vector3, up: THREE.Vector3, moveVel: THREE.Vector3, speedRatio: number): void {
    if (
      !this.solisKickVel ||
      !this.solisKickAge ||
      !this.solisKickMaxAge ||
      !this.solisKickBaseSize ||
      !this.solisKickPeakAlpha ||
      !this.solisKickPoints
    ) {
      return;
    }
    const posAttr = this.solisKickPoints.geometry.attributes.position as THREE.BufferAttribute;
    const maxKick = this.solisKickAge.length;
    const idx = this.solisKickCursor;
    this.solisKickCursor = (this.solisKickCursor + 1) % maxKick;
    const i3 = idx * 3;

    // Slight alternating paw side offset anchored strictly to this ground spot
    const side = this._shipTmpC.crossVectors(up, moveVel);
    if (side.lengthSq() > 0.01) {
      side.normalize();
    } else {
      side.set(1, 0, 0);
    }
    this.solisStrideSide *= -1;
    const spread = (Math.random() - 0.5) * 0.45 + this.solisStrideSide * 0.18;
    const px = worldPos.x + side.x * spread + up.x * (0.10 + Math.random() * 0.22);
    const py = worldPos.y + side.y * spread + up.y * (0.10 + Math.random() * 0.22);
    const pz = worldPos.z + side.z * spread + up.z * (0.10 + Math.random() * 0.22);
    posAttr.setXYZ(idx, px, py, pz);

    // Kick slightly backward + gently upward + tiny random scatter, completely independent after spawn!
    const kickBack = 0.22 + Math.random() * 0.22;
    const lift = 0.75 + speedRatio * 1.15 + Math.random() * 0.75;
    const sideKick = (Math.random() - 0.5) * (0.9 + speedRatio * 0.9);
    this.solisKickVel[i3] = -moveVel.x * kickBack + up.x * lift + side.x * sideKick;
    this.solisKickVel[i3 + 1] = -moveVel.y * kickBack + up.y * lift + side.y * sideKick;
    this.solisKickVel[i3 + 2] = -moveVel.z * kickBack + up.z * lift + side.z * sideKick;

    this.solisKickAge[idx] = 0;
    this.solisKickMaxAge[idx] = 0.95 + Math.random() * 1.05;
    this.solisKickBaseSize[idx] = 1.9 + speedRatio * 1.6 + Math.random() * 1.1;
    this.solisKickPeakAlpha[idx] = 0.34 + speedRatio * 0.24;
  }

  private updateSecondPlanetVisuals(worldElapsedSec: number, delta: number): void {
    const p2Cel = getPlanet2CelestialPositions(worldElapsedSec);
    if (this.planet2CloudMat) {
      this.planet2CloudMat.uniforms.uTime.value = worldElapsedSec;
      this.planet2CloudMat.uniforms.uSunDir.value.set(p2Cel.sunDir.x, p2Cel.sunDir.y, p2Cel.sunDir.z).normalize();
      const altP2 = Math.max(0, this.playerPos.distanceTo(this.planet2Center) - PLANET2_RADIUS);
      // Fade orbital shell only right inside the inner atmosphere so sky dome clouds take over cleanly
      this.planet2CloudMat.uniforms.uOpacity.value =
        this.activePlanet === 'ember' ? THREE.MathUtils.smoothstep(altP2, 72, 130) * 0.58 : 0.55;
    }
    if (this.planet2AtmoInnerMat && this.planet2AtmoOuterMat) {
      const altP2 = Math.max(0, this.playerPos.distanceTo(this.planet2Center) - PLANET2_RADIUS);
      const fade = this.activePlanet === 'ember' ? THREE.MathUtils.smoothstep(altP2, 70, 135) : 1.0;
      this.planet2AtmoInnerMat.uniforms.uSunDir.value.set(p2Cel.sunDir.x, p2Cel.sunDir.y, p2Cel.sunDir.z).normalize();
      this.planet2AtmoOuterMat.uniforms.uSunDir.value.set(p2Cel.sunDir.x, p2Cel.sunDir.y, p2Cel.sunDir.z).normalize();
      this.planet2AtmoInnerMat.uniforms.uOpacity.value = fade;
      this.planet2AtmoOuterMat.uniforms.uOpacity.value = fade;
    }

    // 1. Planet-anchored ambient dust drifting freely over Solis's own dusty soil patches
    if (
      this.solisDustPoints &&
      this.solisDustMat &&
      this.solisDustAnchors &&
      this.solisDustTangents &&
      this.solisDustCross &&
      this.solisDustNormals &&
      this.solisDustMeta
    ) {
      if (this.activePlanet !== 'ember') {
        this.solisDustPoints.visible = false;
        if (this.solisKickPoints) this.solisKickPoints.visible = false;
        return;
      }

      const cellSize = 22.0;
      const bcx = Math.floor((this.playerPos.x - this.planet2Center.x) / cellSize);
      const bcy = Math.floor((this.playerPos.y - this.planet2Center.y) / cellSize);
      const bcz = Math.floor((this.playerPos.z - this.planet2Center.z) / cellSize);
      const cellKey = `${bcx},${bcy},${bcz}`;
      if (cellKey !== this.solisDustCellKey) {
        this.solisDustCellKey = cellKey;
        this.rebuildSolisAmbientDustCells(bcx, bcy, bcz);
      }

      const alt = Math.max(
        0,
        this.playerPos.distanceTo(this.planet2Center) -
          getPlanet2SurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z),
      );
      const altFade = 1.0 - THREE.MathUtils.smoothstep(alt, 22, 52);
      const targetOp = altFade * 0.85;
      this.solisDustMat.uniforms.uGlobalOpacity.value = THREE.MathUtils.damp(
        this.solisDustMat.uniforms.uGlobalOpacity.value,
        targetOp,
        3.5,
        delta,
      );
      this.solisDustPoints.visible =
        this.solisDustMat.uniforms.uGlobalOpacity.value > 0.01 && this.solisDustActiveCount > 0;

      if (this.solisDustPoints.visible) {
        const posAttr = this.solisDustPoints.geometry.attributes.position as THREE.BufferAttribute;
        const alphaAttr = this.solisDustPoints.geometry.attributes.aAlpha as THREE.BufferAttribute;
        const anchors = this.solisDustAnchors;
        const tangents = this.solisDustTangents;
        const cross = this.solisDustCross;
        const normals = this.solisDustNormals;
        const meta = this.solisDustMeta;
        const t = worldElapsedSec;

        for (let i = 0; i < this.solisDustActiveCount; i++) {
          const i3 = i * 3;
          const i4 = i * 4;
          const phase = meta[i4];
          const speed = meta[i4 + 1];
          const baseAlpha = meta[i4 + 2];
          const amp = meta[i4 + 3];

          // Smooth wind-carried drift strictly relative to this particle's OWN fixed planet anchor
          const span = amp * 2.0;
          const raw = (t * speed + phase) % span;
          const u = raw / span; // [0..1]
          const sAlong = raw - amp;
          const sCross = Math.sin(t * 0.55 + phase * 1.7) * 2.1;
          const sVert = Math.sin(t * 0.85 + phase * 2.3) * 0.65;
          const edgeFade = Math.sin(u * Math.PI); // smooth fade-in & fade-out on wind

          posAttr.setXYZ(
            i,
            anchors[i3] + tangents[i3] * sAlong + cross[i3] * sCross + normals[i3] * sVert,
            anchors[i3 + 1] + tangents[i3 + 1] * sAlong + cross[i3 + 1] * sCross + normals[i3 + 1] * sVert,
            anchors[i3 + 2] + tangents[i3 + 2] * sAlong + cross[i3 + 2] * sCross + normals[i3 + 2] * sVert,
          );
          alphaAttr.setX(i, baseAlpha * edgeFade);
        }
        posAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
      }
    }

    // 2. Temporary localized dust kick-up right at the exact ground spot where the cat passes
    if (
      this.solisKickPoints &&
      this.solisKickVel &&
      this.solisKickAge &&
      this.solisKickMaxAge &&
      this.solisKickBaseSize &&
      this.solisKickPeakAlpha
    ) {
      if (this.isGrounded && !this.activeShipRide && !this.activeSlideRide && !this.activeSwingRide && !this.activeSeesawRide) {
        const up = this.playerUp;
        const vRad = this.playerVel.dot(up);
        const hVel = this._shipTmpA.copy(this.playerVel).addScaledVector(up, -vRad);
        const hSpeed = hVel.length();
        const dryGrass = getPlanet2DryGrassFactor(up.x, up.y, up.z);
        const dustSpotFactor = Math.max(0, 1.0 - THREE.MathUtils.smoothstep(dryGrass, 0.34, 0.60));
        if (hSpeed > 2.2 && dustSpotFactor > 0.08) {
          const speedRatio = Math.min(1.0, (hSpeed - 2.2) / 14.0);
          const emitRate = (4.5 + speedRatio * 18.0) * dustSpotFactor;
          this.solisKickEmitAccum += emitRate * delta;
          let emitted = 0;
          while (this.solisKickEmitAccum >= 1.0 && emitted < 4) {
            this.solisKickEmitAccum -= 1.0;
            this.emitSolisKickPuff(this.playerPos, up, hVel, speedRatio);
            emitted++;
          }
        }
      }

      const posAttr = this.solisKickPoints.geometry.attributes.position as THREE.BufferAttribute;
      const sizeAttr = this.solisKickPoints.geometry.attributes.aSize as THREE.BufferAttribute;
      const alphaAttr = this.solisKickPoints.geometry.attributes.aAlpha as THREE.BufferAttribute;
      const drag = Math.exp(-2.2 * delta);
      let anyAlive = false;

      for (let i = 0; i < this.solisKickAge.length; i++) {
        const age = this.solisKickAge[i] + delta;
        const maxAge = this.solisKickMaxAge[i];
        if (age >= maxAge) {
          this.solisKickAge[i] = maxAge;
          alphaAttr.setX(i, 0);
          continue;
        }
        anyAlive = true;
        this.solisKickAge[i] = age;
        const i3 = i * 3;
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        const pz = posAttr.getZ(i);

        // Compute Solis local normal & gentle prevailing wind at THIS particle's own spot
        const lx = px - this.planet2Center.x;
        const ly = py - this.planet2Center.y;
        const lz = pz - this.planet2Center.z;
        const lLen = Math.hypot(lx, ly, lz) || 1;
        const nx = lx / lLen;
        const ny = ly / lLen;
        const nz = lz / lLen;

        // Subtle wind carry + gentle settling gravity back toward Solis ground
        let vx = this.solisKickVel[i3] * drag;
        let vy = this.solisKickVel[i3 + 1] * drag;
        let vz = this.solisKickVel[i3 + 2] * drag;
        let wx = nz;
        let wy = 0;
        let wz = -nx;
        const wLen = Math.hypot(wx, wy, wz) || 1;
        wx /= wLen;
        wz /= wLen;
        vx += (wx * 1.1 - nx * 2.2) * delta;
        vy += (wy * 1.1 - ny * 2.2) * delta;
        vz += (wz * 1.1 - nz * 2.2) * delta;
        this.solisKickVel[i3] = vx;
        this.solisKickVel[i3 + 1] = vy;
        this.solisKickVel[i3 + 2] = vz;

        let nextPx = px + vx * delta;
        let nextPy = py + vy * delta;
        let nextPz = pz + vz * delta;
        // Keep kicked-up dust gently above terrain surface
        const nLx = nextPx - this.planet2Center.x;
        const nLy = nextPy - this.planet2Center.y;
        const nLz = nextPz - this.planet2Center.z;
        const nLen = Math.hypot(nLx, nLy, nLz) || 1;
        const minR = getPlanet2SurfaceRadius(nLx / nLen, nLy / nLen, nLz / nLen) + 0.08;
        if (nLen < minR) {
          const s = minR / nLen;
          nextPx = this.planet2Center.x + nLx * s;
          nextPy = this.planet2Center.y + nLy * s;
          nextPz = this.planet2Center.z + nLz * s;
        }
        posAttr.setXYZ(i, nextPx, nextPy, nextPz);

        const p = age / maxAge;
        const fade = p < 0.14 ? p / 0.14 : Math.pow(Math.max(0, 1.0 - (p - 0.14) / 0.86), 1.45);
        sizeAttr.setX(i, this.solisKickBaseSize[i] * (1.0 + p * 0.85));
        alphaAttr.setX(i, this.solisKickPeakAlpha[i] * fade);
      }

      this.solisKickPoints.visible = anyAlive;
      if (anyAlive) {
        posAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
      }
    }
  }

  private buildPlanetProps(): void {
    const props = generatePlanetProps();
    const barkTex = createBarkTexture(this.maxAnisotropy);
    const blossomTex = createBlossomTexture(this.maxAnisotropy);
    const woodTex = createWoodTexture(this.maxAnisotropy);
    const yarnTex = createYarnTexture(this.maxAnisotropy);

    const rockTex = createRockTextures(this.maxAnisotropy);
    this.rockTextures = rockTex;

    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkTex.map,
      bumpMap: barkTex.bumpMap,
      bumpScale: 0.28,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      map: blossomTex,
      color: 0xffffff,
      roughness: 0.76,
      metalness: 0.0,
      envMapIntensity: 0.55,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      map: rockTex.albedoMap,
      normalMap: rockTex.normalMap,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: rockTex.roughnessMap,
      roughness: 0.96,
      metalness: 0.04,
      envMapIntensity: 0.72,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.80,
      metalness: 0.02,
      envMapIntensity: 0.60,
    });
    const platformTopMat = new THREE.MeshStandardMaterial({
      color: 0xd98fa6,
      roughness: 0.68,
      metalness: 0.02,
    });
    const trampRingMat = new THREE.MeshStandardMaterial({
      color: 0xd95f8e,
      roughness: 0.42,
      metalness: 0.12,
    });
    const trampMat = new THREE.MeshStandardMaterial({
      color: 0x99345d,
      roughness: 0.62,
      metalness: 0.05,
    });

    // 1. Seasonal Trees (trunks, bare winter branches, 3-lobe staggered canopies + spring fruits & winter citrus!)
    const treeCount = props.trees.length;
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.56, 1, 9);
    trunkGeo.translate(0, 0.5, 0);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;

    // Delicate forked bare branches visible cleanly when trees shed leaves in autumn & winter
    const branchGeo = new THREE.CylinderGeometry(0.08, 0.20, 1, 6);
    branchGeo.translate(0, 0.5, 0);
    const branchInst = new THREE.InstancedMesh(branchGeo, trunkMat, treeCount * 3);
    branchInst.castShadow = true;
    branchInst.receiveShadow = true;

    const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount * 3);
    canopyInst.castShadow = true;
    canopyInst.receiveShadow = true;
    this.canopyInst = canopyInst;
    this.canopyLobeData = [];

    const dummy = new THREE.Object3D();
    const tmpTint = new THREE.Color();

    // Shared fruit materials & geometry for hanging tree fruits (Spring/Summer/Autumn + Winter citrus!)
    const fruitGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const fruitStemGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.24, 5);
    const fruitStemMat = new THREE.MeshStandardMaterial({ color: 0x4b3321, roughness: 0.88 });
    const fruitMats: Record<FruitKind, THREE.MeshStandardMaterial> = {
      cherry: new THREE.MeshStandardMaterial({ color: 0xc9253f, roughness: 0.24, metalness: 0.06 }),
      peach: new THREE.MeshStandardMaterial({ color: 0xf28d57, roughness: 0.42, metalness: 0.02 }),
      plum: new THREE.MeshStandardMaterial({ color: 0x6f2d73, roughness: 0.34, metalness: 0.05 }),
      orange: new THREE.MeshStandardMaterial({ color: 0xf47b20, roughness: 0.54, metalness: 0.02 }),
      lemon: new THREE.MeshStandardMaterial({ color: 0xf2d130, roughness: 0.50, metalness: 0.02 }),
    };

    const buildFruitCluster = (tr: typeof props.trees[number], idx: number, kind: FruitKind, pos: THREE.Vector3, q: THREE.Quaternion) => {
      const grp = new THREE.Group();
      grp.position.copy(pos);
      grp.quaternion.copy(q);
      const fMat = fruitMats[kind];
      for (let f = 0; f < 4; f++) {
        const ang = (f / 4) * Math.PI * 2 + (idx % 5) * 0.4 + (kind === 'orange' || kind === 'lemon' ? 0.38 : 0);
        const rad = tr.canopyRadius * (0.48 + (f % 2) * 0.14);
        const fx = Math.cos(ang) * rad;
        const fz = Math.sin(ang) * rad;
        const fy = tr.trunkHeight - 0.55 - (f % 2) * 0.22;
        const berry = new THREE.Mesh(fruitGeo, fMat);
        berry.position.set(fx, fy, fz);
        if (kind === 'plum') berry.scale.set(0.95, 1.12, 0.95);
        else if (kind === 'cherry') berry.scale.setScalar(0.84);
        else if (kind === 'lemon') berry.scale.set(1.22, 0.86, 0.86);
        else if (kind === 'orange') berry.scale.set(1.06, 0.98, 1.06);
        grp.add(berry);
        const st = new THREE.Mesh(fruitStemGeo, fruitStemMat);
        st.position.set(fx, fy + 0.22, fz);
        grp.add(st);
      }
      return grp;
    };

    props.trees.forEach((tr, idx) => {
      const dir = new THREE.Vector3(tr.dir.x, tr.dir.y, tr.dir.z).normalize();
      const baseR = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);

      const pos = dir.clone().multiplyScalar(baseR - 0.35);
      const q = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      const tiltQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(tr.tiltX, idx * 1.1, tr.tiltZ));
      q.multiply(tiltQ);

      dummy.position.copy(pos);
      dummy.quaternion.copy(q);
      dummy.scale.set(tr.trunkRadius * 1.85, tr.trunkHeight + 0.35, tr.trunkRadius * 1.85);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      // 3 forked natural limbs radiating inside the crown for realistic bare winter silhouette
      for (let b = 0; b < 3; b++) {
        const bAng = (b / 3) * Math.PI * 2 + idx * 0.7;
        const bLen = tr.canopyRadius * (0.95 + (b % 2) * 0.22);
        const bStart = new THREE.Vector3(0, tr.trunkHeight * 0.72 + b * 0.22, 0).applyQuaternion(q);
        const bLocalQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.62, bAng, 0.14));
        dummy.position.copy(pos).add(bStart);
        dummy.quaternion.copy(q).multiply(bLocalQ);
        dummy.scale.set(tr.trunkRadius * 0.75, bLen, tr.trunkRadius * 0.75);
        dummy.updateMatrix();
        branchInst.setMatrixAt(idx * 3 + b, dummy.matrix);
      }

      // Hanging fruit clusters: Spring/Summer/Autumn AND Winter citrus (naranjas y limones)
      const summerFruitKind = SPRING_FRUIT_KINDS[tr.id % SPRING_FRUIT_KINDS.length];
      const winterFruitKind = WINTER_CITRUS_KINDS[tr.id % WINTER_CITRUS_KINDS.length];
      const summerFruitGroup = buildFruitCluster(tr, idx, summerFruitKind, pos, q);
      const winterFruitGroup = buildFruitCluster(tr, idx, winterFruitKind, pos, q);
      winterFruitGroup.visible = false;
      this.scene.add(summerFruitGroup, winterFruitGroup);

      this.treeColliders.push({
        id: tr.id,
        dir,
        baseRadius: baseR,
        trunkRadius: tr.trunkRadius,
        trunkHeight: tr.trunkHeight,
        summerFruitKind,
        winterFruitKind,
        fruitKind: summerFruitKind,
        summerFruitGroup,
        winterFruitGroup,
        fruitGroup: summerFruitGroup,
        fruitReadyAtMs: 0,
      });

      // Deterministic staggered autumn leaf drop phase per tree (0..0.62) so trees never drop all at once!
      const dropPhase = (Math.abs(Math.sin(tr.id * 12.9898 + 4.1414) * 43758.5453) % 1) * 0.62;

      const lobeOffsets = [
        { ox: 0, oy: tr.trunkHeight + 0.5, oz: 0, sc: 1.0 },
        { ox: tr.canopyRadius * 0.42, oy: tr.trunkHeight - 0.1, oz: tr.canopyRadius * 0.18, sc: 0.72 },
        { ox: -tr.canopyRadius * 0.38, oy: tr.trunkHeight + 0.05, oz: -tr.canopyRadius * 0.28, sc: 0.68 },
      ];
      lobeOffsets.forEach((lb, lIdx) => {
        const localOff = new THREE.Vector3(lb.ox, lb.oy, lb.oz).applyQuaternion(q);
        const lobePos = pos.clone().add(localOff);
        const scaleX = tr.canopyRadius * lb.sc * 1.05;
        const scaleY = tr.canopyRadius * lb.sc * 0.74;
        const scaleZ = tr.canopyRadius * lb.sc;
        dummy.position.copy(lobePos);
        dummy.quaternion.copy(q);
        dummy.scale.set(scaleX, scaleY, scaleZ);
        dummy.updateMatrix();
        const cIndex = idx * 3 + lIdx;
        canopyInst.setMatrixAt(cIndex, dummy.matrix);
        tmpTint.setHSL(0.95 + tr.hueShift, 0.48, 0.87 + (lIdx - 1) * 0.03);
        canopyInst.setColorAt(cIndex, tmpTint);

        this.canopyLobeData.push({
          pos: lobePos,
          quat: q.clone(),
          scaleX,
          scaleY,
          scaleZ,
          hueShift: tr.hueShift,
          lobeIdx: lIdx,
          dropPhase,
        });
      });
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    branchInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    branchInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    this.scene.add(trunkInst, branchInst, canopyInst);

    // 1b. Realistic Potato Plants (dark soil mound, leafy green stems, white blossoms & peeking tubers)
    const moundGeo = new THREE.SphereGeometry(0.62, 10, 7);
    moundGeo.scale(1.15, 0.34, 1.08);
    const moundMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.96, metalness: 0.0 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x456f2e, roughness: 0.78 });
    const leafGeo = new THREE.SphereGeometry(0.24, 7, 5);
    leafGeo.scale(1.3, 0.28, 0.82);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x588a3a, roughness: 0.74 });
    const flowerGeo = new THREE.SphereGeometry(0.065, 6, 5);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xfbf7e9, roughness: 0.52 });
    const tuberGeo = new THREE.SphereGeometry(0.18, 9, 7);
    tuberGeo.scale(1.35, 0.82, 0.95);
    const tuberMat = new THREE.MeshStandardMaterial({ color: 0xb0844f, roughness: 0.90 });

    props.potatoPlants.forEach((pp) => {
      const dir = new THREE.Vector3(pp.dir.x, pp.dir.y, pp.dir.z).normalize();
      const baseR = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);

      const group = new THREE.Group();
      const q = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(this._worldUpConst, pp.rotY));
      group.position.copy(dir).multiplyScalar(baseR);
      group.quaternion.copy(q);

      const mound = new THREE.Mesh(moundGeo, moundMat);
      mound.position.y = 0.04;
      mound.receiveShadow = true;
      group.add(mound);

      for (let s = 0; s < 4; s++) {
        const ang = (s / 4) * Math.PI * 2 + 0.35;
        const h = 0.42 + (s % 2) * 0.16;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, h, 5), stemMat);
        stem.position.set(Math.cos(ang) * 0.16, h * 0.5 + 0.08, Math.sin(ang) * 0.16);
        stem.rotation.z = -Math.cos(ang) * 0.32;
        stem.rotation.x = Math.sin(ang) * 0.32;
        group.add(stem);

        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(Math.cos(ang) * 0.34, h + 0.02, Math.sin(ang) * 0.34);
        leaf.rotation.y = -ang;
        leaf.rotation.z = -0.22;
        group.add(leaf);

        if (s % 2 === 0) {
          const blossom = new THREE.Mesh(flowerGeo, flowerMat);
          blossom.position.set(Math.cos(ang) * 0.24, h + 0.16, Math.sin(ang) * 0.24);
          group.add(blossom);
        }
      }

      const tuberGroup = new THREE.Group();
      for (let t = 0; t < pp.tuberCount; t++) {
        const ang = (t / pp.tuberCount) * Math.PI * 2 + 0.5;
        const tuber = new THREE.Mesh(tuberGeo, tuberMat);
        tuber.position.set(Math.cos(ang) * 0.38, 0.13, Math.sin(ang) * 0.38);
        tuber.rotation.set(0.2, ang, 0.12);
        tuber.castShadow = true;
        tuberGroup.add(tuber);
      }
      group.add(tuberGroup);
      this.scene.add(group);

      this.potatoPlants.push({
        id: pp.id,
        dir,
        baseRadius: baseR,
        plantGroup: group,
        tuberGroup,
        readyAtMs: 0,
      });
    });

    // 2. Natural Organic Granite Boulders & Shoreline Stones (displaced + seamless box-projected rock UVs)
    const buildOrganicBoulderGeo = (seed: number): THREE.BufferGeometry => {
      const base = new THREE.IcosahedronGeometry(1, 1);
      const bPos = base.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < bPos.count; vi++) {
        let x = bPos.getX(vi);
        let y = bPos.getY(vi);
        let z = bPos.getZ(vi);
        const len = Math.hypot(x, y, z) || 1;
        x /= len; y /= len; z /= len;
        // Layered faceted cleavage planes + organic erosion
        const f1 = Math.sin(x * 3.1 + seed) * Math.cos(y * 2.7 - seed * 0.6) * Math.sin(z * 2.9 + seed * 0.4);
        const f2 = Math.abs(Math.sin(x * 5.2 - z * 4.6 + seed * 1.7)) - 0.45;
        const f3 = Math.cos(y * 6.4 + x * 4.1 - seed) * 0.5;
        let disp = 0.88 + f1 * 0.16 - f2 * 0.12 + f3 * 0.06;
        // Slightly flatten underside so rocks seat naturally into the soil
        if (y < -0.25) disp *= 1.0 - (Math.min(1, (-y - 0.25) / 0.75)) * 0.20;
        bPos.setXYZ(vi, x * disp, y * disp, z * disp);
      }
      base.computeVertexNormals();
      // Preserve smooth organic normals while assigning seamless triplanar-style UVs per triangle
      const geo = base.toNonIndexed();
      base.dispose();
      const gPos = geo.attributes.position as THREE.BufferAttribute;
      const uvs = new Float32Array(gPos.count * 2);
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const c = new THREE.Vector3();
      const ab = new THREE.Vector3();
      const ac = new THREE.Vector3();
      const fn = new THREE.Vector3();
      for (let t = 0; t < gPos.count; t += 3) {
        a.fromBufferAttribute(gPos, t);
        b.fromBufferAttribute(gPos, t + 1);
        c.fromBufferAttribute(gPos, t + 2);
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        fn.crossVectors(ab, ac);
        const ax = Math.abs(fn.x);
        const ay = Math.abs(fn.y);
        const az = Math.abs(fn.z);
        for (let k = 0; k < 3; k++) {
          const vi = t + k;
          const vx = gPos.getX(vi);
          const vy = gPos.getY(vi);
          const vz = gPos.getZ(vi);
          if (ax >= ay && ax >= az) {
            uvs[vi * 2] = vz * 0.55 + 0.5;
            uvs[vi * 2 + 1] = vy * 0.55 + 0.5;
          } else if (ay >= ax && ay >= az) {
            uvs[vi * 2] = vx * 0.55 + 0.5;
            uvs[vi * 2 + 1] = vz * 0.55 + 0.5;
          } else {
            uvs[vi * 2] = vx * 0.55 + 0.5;
            uvs[vi * 2 + 1] = vy * 0.55 + 0.5;
          }
        }
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.computeBoundingSphere();
      return geo;
    };

    const rockGeo = buildOrganicBoulderGeo(1.7);
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, props.rocks.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;

    const rockPalette = [
      new THREE.Color('#d8d4ce'), // light weathered granite
      new THREE.Color('#b6b0a7'), // neutral fieldstone
      new THREE.Color('#c8bcae'), // warm sandstone-grey
      new THREE.Color('#9ea2a6'), // cool river slate
      new THREE.Color('#b9bea8'), // faint mossy stone
    ];

    props.rocks.forEach((rk, i) => {
      const dir = new THREE.Vector3(rk.dir.x, rk.dir.y, rk.dir.z).normalize();
      const baseR = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
      const centerPos = dir.clone().multiplyScalar(baseR + rk.radius * rk.squashY * 0.32);

      this.rockColliders.push({
        dir,
        worldCenter: centerPos,
        radius: rk.radius * 0.92,
      });

      const q = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 0.3, rk.rotY, i * 0.2)));
      dummy.position.copy(centerPos);
      dummy.quaternion.copy(q);
      dummy.scale.set(rk.radius, rk.radius * rk.squashY, rk.radius * 0.92);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      tmpTint.copy(rockPalette[i % rockPalette.length]);
      tmpTint.offsetHSL(((i % 7) - 3) * 0.008, 0, ((i % 5) - 2) * 0.032);
      rockInst.setColorAt(i, tmpTint);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    this.scene.add(rockInst);

    // Subtle natural shoreline stones hugging each pond rim (decorative low pebbles)
    const pondStoneCount = props.ponds.length * 18;
    if (pondStoneCount > 0) {
      const pondStoneInst = new THREE.InstancedMesh(rockGeo, rockMat, pondStoneCount);
      pondStoneInst.castShadow = false;
      pondStoneInst.receiveShadow = true;
      let pIdx = 0;
      const tmpT1 = new THREE.Vector3();
      const tmpT2 = new THREE.Vector3();
      props.ponds.forEach((p, pi) => {
        const dir = new THREE.Vector3(p.dir.x, p.dir.y, p.dir.z).normalize();
        if (Math.abs(dir.y) < 0.9) tmpT1.set(0, 1, 0).cross(dir).normalize();
        else tmpT1.set(1, 0, 0).cross(dir).normalize();
        tmpT2.crossVectors(dir, tmpT1).normalize();
        for (let k = 0; k < 18; k++) {
          const ang = (k / 18) * Math.PI * 2 + Math.sin(k * 3.1 + pi) * 0.14;
          const distM = p.radius * (0.94 + Math.sin(k * 5.7) * 0.08);
          const sDir = dir
            .clone()
            .multiplyScalar(PLANET_RADIUS)
            .addScaledVector(tmpT1, Math.cos(ang) * distM)
            .addScaledVector(tmpT2, Math.sin(ang) * distM)
            .normalize();
          const sR = getPlanetSurfaceRadius(sDir.x, sDir.y, sDir.z);
          const sz = 0.28 + ((k * 37 + pi * 13) % 10) * 0.048;
          const sq = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, sDir);
          sq.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, ang + k * 0.7, 0.08)));
          dummy.position.copy(sDir).multiplyScalar(sR + sz * 0.16);
          dummy.quaternion.copy(sq);
          dummy.scale.set(sz * 1.25, sz * 0.56, sz * 0.95);
          dummy.updateMatrix();
          pondStoneInst.setMatrixAt(pIdx, dummy.matrix);
          tmpTint.copy(rockPalette[(pIdx + 2) % rockPalette.length]).multiplyScalar(0.84);
          pondStoneInst.setColorAt(pIdx, tmpTint);
          pIdx++;
        }
      });
      pondStoneInst.instanceMatrix.needsUpdate = true;
      if (pondStoneInst.instanceColor) pondStoneInst.instanceColor.needsUpdate = true;
      pondStoneInst.computeBoundingSphere();
      this.scene.add(pondStoneInst);
    }

    // 3. Bouncing Trampolines (composite frame + mat + 4 support legs)
    props.trampolines.forEach((tr) => {
      const dir = new THREE.Vector3(tr.dir.x, tr.dir.y, tr.dir.z).normalize();
      const baseR = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);

      const group = new THREE.Group();
      const q = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      group.position.copy(dir).multiplyScalar(baseR);
      group.quaternion.copy(q);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(tr.radius * 0.95, 0.24, 10, 28),
        trampRingMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = tr.heightOffset;
      ring.castShadow = true;
      group.add(ring);

      const matMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(tr.radius * 0.90, tr.radius * 0.90, 0.14, 24),
        trampMat,
      );
      matMesh.position.y = tr.heightOffset - 0.02;
      matMesh.receiveShadow = true;
      group.add(matMesh);

      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + 0.4;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, tr.heightOffset + 0.4, 8), woodMat);
        leg.position.set(
          Math.cos(ang) * tr.radius * 0.85,
          (tr.heightOffset - 0.4) * 0.5,
          Math.sin(ang) * tr.radius * 0.85,
        );
        leg.castShadow = true;
        group.add(leg);
      }

      this.scene.add(group);
      this.trampolineColliders.push({
        dir,
        baseRadius: baseR,
        surfaceRadius: baseR + tr.heightOffset,
        radius: tr.radius,
        heightOffset: tr.heightOffset,
        matMesh,
        ringMesh: ring,
        deflection: 0,
        deflectionVel: 0,
        rimShake: 0,
        rimShakeVel: 0,
      });
    });

    // 4. Cat Playground Towers (solid standable top platforms + climbing trim!)
    props.towers.forEach((tw) => {
      const dir = new THREE.Vector3(tw.dir.x, tw.dir.y, tw.dir.z).normalize();
      const baseR = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);

      const group = new THREE.Group();
      const q = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      group.position.copy(dir).multiplyScalar(baseR);
      group.quaternion.copy(q);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(tw.pillarRadius, tw.pillarRadius * 1.15, tw.height + 0.8, 12),
        woodMat,
      );
      pillar.position.y = tw.height * 0.5 - 0.4;
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);

      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(tw.platformRadius, tw.platformRadius * 0.96, tw.platformThickness, 20),
        platformTopMat,
      );
      deck.position.y = tw.height;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      // Trim rim under platform
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(tw.platformRadius * 0.97, 0.12, 8, 24),
        woodMat,
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = tw.height - tw.platformThickness * 0.45;
      group.add(rim);

      // Ground collar brace
      const brace = new THREE.Mesh(
        new THREE.CylinderGeometry(tw.pillarRadius * 1.6, tw.pillarRadius * 2.0, 0.45, 12),
        woodMat,
      );
      brace.position.y = 0.08;
      group.add(brace);

      this.scene.add(group);
      this.towerColliders.push({
        dir,
        baseRadius: baseR,
        pillarRadius: tw.pillarRadius,
        height: tw.height,
        platformRadius: tw.platformRadius,
        platformThickness: tw.platformThickness,
      });
    });

    // 5. Shimmering Pond Water (curved cap sitting flush in carved basin!)
    props.ponds.forEach((p) => {
      const dir = new THREE.Vector3(p.dir.x, p.dir.y, p.dir.z).normalize();
      const waterGeo = new THREE.CylinderGeometry(p.radius, p.radius, 0.25, 36);
      const waterMat = new THREE.MeshPhysicalMaterial({
        color: 0xd97b96,
        roughness: 0.06,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        iridescence: 0.35,
        iridescenceIOR: 1.33,
        envMapIntensity: 1.65,
        transparent: true,
        opacity: 0.80,
        depthWrite: false,
      });
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.position.copy(dir).multiplyScalar(p.surfaceRadius);
      water.quaternion.setFromUnitVectors(this._worldUpConst, dir);
      water.receiveShadow = true;
      this.scene.add(water);
    });

    // 6. Interactive Rolling Yarn Balls
    props.yarnSpawns.forEach((sp) => {
      const dir = new THREE.Vector3(sp.dir.x, sp.dir.y, sp.dir.z).normalize();
      const r = getPlanetSurfaceRadius(dir.x, dir.y, dir.z) + sp.radius;
      const geo = new THREE.SphereGeometry(sp.radius, 20, 16);
      const mat = new THREE.MeshStandardMaterial({
        map: yarnTex,
        color: sp.color,
        roughness: 0.82,
        metalness: 0.02,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.copy(dir).multiplyScalar(r);
      this.scene.add(mesh);

      const shadowGeo = new THREE.PlaneGeometry(sp.radius * 2.5, sp.radius * 2.5);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.44,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      this.scene.add(shadow);

      this.yarnEntities.set(sp.id, {
        id: sp.id,
        radius: sp.radius,
        mesh,
        shadow,
        pos: mesh.position.clone(),
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        dirtyTimer: 0,
      });
    });

    // 7. Realistic Physical Playground Structures (Seesaws, 3-Tier Dark-Pink Swings & Dual Giant Slides)
    const pgMats = createPlaygroundMaterials({
      gold: createBrushedGoldTextureSet(this.maxAnisotropy),
      burgundy: createBurgundyLacquerTextureSet(this.maxAnisotropy),
      darkPink: createDarkPinkMetalTextureSet(this.maxAnisotropy),
      rope: createRopeTextureSet(this.maxAnisotropy),
      spottedSlide: createBurgundyPinkSpotSlideTextureSet(this.maxAnisotropy),
      deck: createDeckPlankTextureSet(this.maxAnisotropy),
    });

    // Seesaws (3 seats per end, gold & burgundy)
    props.seesaws.forEach((ssData) => {
      const dir = new THREE.Vector3(ssData.dir.x, ssData.dir.y, ssData.dir.z).normalize();
      const baseRadius = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
      const basePos = dir.clone().multiplyScalar(baseRadius);
      const quat = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(this._worldUpConst, ssData.yaw);
      quat.multiply(yawQ);
      const invQuat = quat.clone().invert();

      const model = buildSeesawModel(ssData, pgMats);
      model.group.position.copy(basePos);
      model.group.quaternion.copy(quat);
      this.scene.add(model.group);
      model.group.updateMatrixWorld(true);

      const sideAWorld = new THREE.Vector3(ssData.beamHalfLength - 2.2, 0.8, 0).applyQuaternion(quat).add(basePos);
      const sideBWorld = new THREE.Vector3(-(ssData.beamHalfLength - 2.2), 0.8, 0).applyQuaternion(quat).add(basePos);

      this.seesawEntities.set(ssData.id, {
        id: ssData.id,
        dir,
        yaw: ssData.yaw,
        baseRadius,
        beamHalfLength: ssData.beamHalfLength,
        pivotHeight: ssData.pivotHeight,
        basePos,
        quat,
        invQuat,
        sideAWorld,
        sideBWorld,
        model,
        state: {
          id: ssData.id,
          seatsA: [null, null, null],
          seatsB: [null, null, null],
          angle: 0,
          angularVel: 0,
          rockPhase: 0,
        },
        displayAngle: 0,
        displayAngVel: 0,
        displayRockPhase: 0,
        lastLocalRockMs: 0,
      });
    });

    // 3-Tier Dark-Pink Metallic Swings (~11 cats tall, 9 unique colors!)
    props.swings.forEach((swData) => {
      const dir = new THREE.Vector3(swData.dir.x, swData.dir.y, swData.dir.z).normalize();
      const baseRadius = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
      const basePos = dir.clone().multiplyScalar(baseRadius);
      const quat = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(this._worldUpConst, swData.yaw);
      quat.multiply(yawQ);
      const invQuat = quat.clone().invert();

      const model = buildTripleSwingModel(swData, pgMats);
      model.group.position.copy(basePos);
      model.group.quaternion.copy(quat);
      this.scene.add(model.group);
      model.group.updateMatrixWorld(true);

      this.swingEntities.set(swData.id, {
        id: swData.id,
        dir,
        yaw: swData.yaw,
        baseRadius,
        width: swData.width,
        levelHeights: swData.levelHeights,
        basePos,
        quat,
        invQuat,
        model,
        state: {
          id: swData.id,
          seats: Array(9).fill(null),
          angles: Array(9).fill(0),
          angVels: Array(9).fill(0),
        },
        displayAngles: Array(9).fill(0),
        displayAngVels: Array(9).fill(0),
      });
    });

    // Giant Dual-Slide Towers (~15 cats tall, real 3-flight switchback stairs!)
    props.slideTowers.forEach((twData) => {
      const dir = new THREE.Vector3(twData.dir.x, twData.dir.y, twData.dir.z).normalize();
      const baseRadius = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
      const basePos = dir.clone().multiplyScalar(baseRadius);
      const quat = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(this._worldUpConst, twData.yaw);
      quat.multiply(yawQ);
      const invQuat = quat.clone().invert();

      const sampleLocalGroundY = (lx: number, lz: number): number => {
        const w = new THREE.Vector3(lx, 0, lz).applyQuaternion(quat).add(basePos);
        const dirW = w.clone().normalize();
        const surfR = getPlanetSurfaceRadius(dirW.x, dirW.y, dirW.z);
        return dirW.multiplyScalar(surfR).sub(basePos).applyQuaternion(invQuat).y;
      };

      const model = buildDualSlideTowerModel(twData, pgMats, sampleLocalGroundY);
      model.group.position.copy(basePos);
      model.group.quaternion.copy(quat);
      this.scene.add(model.group);
      model.group.updateMatrixWorld(true);

      const entry0 = model.slides[0].entryLocal.clone().applyQuaternion(quat).add(basePos);
      const entry1 = model.slides[1].entryLocal.clone().applyQuaternion(quat).add(basePos);

      const buildSlideLut = (slideObj: { curve: THREE.CatmullRomCurve3; length: number }): SlideLUT => {
        const samples = 160;
        const pts = new Float32Array((samples + 1) * 3);
        const tans = new Float32Array((samples + 1) * 3);
        const ups = new Float32Array((samples + 1) * 3);
        const p = new THREE.Vector3();
        const t = new THREE.Vector3();
        const r = new THREE.Vector3();
        const u = new THREE.Vector3();
        for (let i = 0; i <= samples; i++) {
          const frac = i / samples;
          slideObj.curve.getPointAt(frac, p);
          slideObj.curve.getTangentAt(frac, t).normalize();
          r.crossVectors(this._worldUpConst, t);
          if (r.lengthSq() < 1e-4) r.set(1, 0, 0);
          r.normalize();
          u.crossVectors(t, r).normalize();
          const b = i * 3;
          pts[b] = p.x; pts[b + 1] = p.y; pts[b + 2] = p.z;
          tans[b] = t.x; tans[b + 1] = t.y; tans[b + 2] = t.z;
          ups[b] = u.x; ups[b + 1] = u.y; ups[b + 2] = u.z;
        }
        return { samples, length: slideObj.length, pts, tans, ups };
      };

      this.slideTowerEntities.push({
        id: twData.id,
        dir,
        yaw: twData.yaw,
        baseRadius,
        platformHeight: twData.platformHeight,
        platformSize: twData.platformSize,
        basePos,
        quat,
        invQuat,
        model,
        slideEntryWorld: [entry0, entry1],
        slideLuts: [buildSlideLut(model.slides[0]), buildSlideLut(model.slides[1])],
      });
    });

    // 8. 10 Sleek Open-Top Dark-Pink Metallic Hover-Ships (6 passenger seats + 1 driver seat)
    this.shipMetalPbr = createShipMetalTextureSet(this.maxAnisotropy);
    this.shipDeckPbr = createShipDeckTextureSet(this.maxAnisotropy);
    this.shipSeatPbr = createShipSeatTextureSet(this.maxAnisotropy);
    props.ships.forEach((shData) => {
      const dir = new THREE.Vector3(shData.dir.x, shData.dir.y, shData.dir.z).normalize();
      const baseRadius = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
      const pos = dir.clone().multiplyScalar(baseRadius);
      const quat = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(this._worldUpConst, shData.yaw);
      quat.multiply(yawQ);
      const invQuat = quat.clone().invert();

      const model = buildDarkPinkShipModel(shData, {
        metalPbr: this.shipMetalPbr!,
        deckPbr: this.shipDeckPbr!,
        seatPbr: this.shipSeatPbr!,
        contactShadowTex: this.contactShadowTex,
      });
      model.group.position.copy(pos);
      model.group.quaternion.copy(quat);
      this.scene.add(model.group);
      this.scene.add(model.groundShadow);
      model.group.updateMatrixWorld(true);

      this.shipEntities.set(shData.id, {
        id: shData.id,
        baseRadius,
        pos: pos.clone(),
        quat: quat.clone(),
        invQuat: invQuat.clone(),
        vel: new THREE.Vector3(),
        prevPos: pos.clone(),
        prevQuat: quat.clone(),
        invPrevQuat: invQuat.clone(),
        targetPos: pos.clone(),
        targetQuat: quat.clone(),
        seats: [null, null, null, null, null, null, null],
        thrustUp: false,
        thrustDown: false,
        isInSpace: false,
        bankPitch: 0,
        bankRoll: 0,
        yokeAngle: 0,
        model,
      });
    });

    // 9. 4 Spacious Double-Sized Empty Physical Houses (28×24m, same 5.4m ceiling height)
    this.houseTextures = {
      wall: createHouseWallTextures(this.maxAnisotropy),
      floor: createHouseFloorTextures(this.maxAnisotropy),
      roof: createHouseRoofTextures(this.maxAnisotropy),
      door: createHouseDoorTextures(this.maxAnisotropy),
    };
    props.houses.forEach((hData) => {
      const dir = new THREE.Vector3(hData.dir.x, hData.dir.y, hData.dir.z).normalize();
      const baseRadius = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);
      const basePos = dir.clone().multiplyScalar(baseRadius);
      const quat = new THREE.Quaternion().setFromUnitVectors(this._worldUpConst, dir);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(this._worldUpConst, hData.yaw);
      quat.multiply(yawQ);
      const invQuat = quat.clone().invert();

      const model = buildHouseModel(hData, this.houseTextures!);
      model.group.position.copy(basePos);
      model.group.quaternion.copy(quat);
      this.scene.add(model.group);
      model.group.updateMatrixWorld(true);

      model.keyHangGroup.visible = !this.ownedHouseKeys.has(hData.id);

      this.houseEntities.set(hData.id, {
        data: hData,
        dir,
        basePos,
        baseRadius,
        quat,
        invQuat,
        state: {
          houseId: hData.id,
          frontOpen: false,
          frontLocked: false,
          roomLeftOpen: false,
          roomRightOpen: false,
          keyOwnerId: null,
        },
        model,
        frontAngle: 0,
        leftAngle: 0,
        rightAngle: 0,
        boltX: HOUSE_DOOR_W - 0.36,
      });
    });
  }

  private buildSeasonalWeatherEffects(): void {
    // 1. Continuous 3D Falling Autumn Leaves around the player
    const leafCount = 160;
    const leafGeo = new THREE.PlaneGeometry(0.28, 0.19);
    const leafMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
    leafInst.frustumCulled = false;
    leafInst.visible = false;

    const palette = [
      new THREE.Color('#d9792b'),
      new THREE.Color('#e6a937'),
      new THREE.Color('#c2492c'),
      new THREE.Color('#d68b5a'),
      new THREE.Color('#c96848'),
    ];
    this.fallingLeafStates = [];
    for (let i = 0; i < leafCount; i++) {
      this.fallingLeafStates.push({
        offsetX: (Math.random() - 0.5) * 38,
        offsetZ: (Math.random() - 0.5) * 38,
        height: Math.random() * 14,
        speedDown: 0.9 + Math.random() * 0.95,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0.55 + Math.random() * 1.15,
        rotSpeedX: (Math.random() - 0.5) * 3.8,
        rotSpeedY: (Math.random() - 0.5) * 4.2,
        rotSpeedZ: (Math.random() - 0.5) * 3.2,
        scale: 0.72 + Math.random() * 0.65,
      });
      leafInst.setColorAt(i, palette[i % palette.length]);
    }
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    this.fallingLeafInst = leafInst;
    this.scene.add(leafInst);

    // 2. Continuous 3D Winter Rain & Wind Streaks around the player
    const rainCount = 360;
    const rainPositions = new Float32Array(rainCount * 2 * 3);
    this.rainDropSeeds = [];
    for (let i = 0; i < rainCount; i++) {
      this.rainDropSeeds.push({
        ox: (Math.random() - 0.5) * 44,
        oz: (Math.random() - 0.5) * 44,
        h: Math.random() * 20,
        speed: 14 + Math.random() * 9,
        len: 0.75 + Math.random() * 0.75,
      });
    }
    const rainGeo = new THREE.BufferGeometry();
    const rainAttr = new THREE.BufferAttribute(rainPositions, 3);
    rainGeo.setAttribute('position', rainAttr);
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe0ff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.frustumCulled = false;
    rainLines.visible = false;
    this.rainLines = rainLines;
    this.rainPosAttr = rainAttr;
    this.scene.add(rainLines);
  }

  private updateSeasonalTerrainColors(tel: SkyTelemetry): void {
    if (!this.planetGeo || !this.baseTerrainColors || !this.terrainUnitDirs || !this.terrainSurfaceMask) return;
    if (
      Math.abs(tel.yellowingFactor - this.lastTerrainYellow) < 0.015 &&
      tel.yearIndex === this.lastTerrainYear &&
      Math.abs(tel.rainFactor - this.lastTerrainRain) < 0.02
    ) {
      return;
    }
    this.lastTerrainYellow = tel.yellowingFactor;
    this.lastTerrainYear = tel.yearIndex;
    this.lastTerrainRain = tel.rainFactor;

    const colorAttr = this.planetGeo.attributes.color as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    const base = this.baseTerrainColors;
    const dirs = this.terrainUnitDirs;
    const mask = this.terrainSurfaceMask;

    const yellowCol = this._terrainYellowCol;
    const winterTint = this._terrainWinterTint;
    const tmp = this._seasonColA;

    for (let i = 0; i < mask.length; i++) {
      const m = mask[i];
      const b0 = i * 3;
      tmp.setRGB(base[b0], base[b0 + 1], base[b0 + 2]);
      if (m > 0) {
        if (tel.yellowingFactor > 0.005) {
          const patch = sampleSummerYellowPatch(dirs[b0], dirs[b0 + 1], dirs[b0 + 2], tel.yearIndex);
          const amt = patch * tel.yellowingFactor * (m === 1 ? 0.78 : 0.42);
          if (amt > 0.001) tmp.lerp(yellowCol, amt);
        }
        if (tel.rainFactor > 0.005) {
          tmp.lerp(winterTint, tel.rainFactor * 0.24);
        }
      }
      arr[b0] = tmp.r;
      arr[b0 + 1] = tmp.g;
      arr[b0 + 2] = tmp.b;
    }
    colorAttr.needsUpdate = true;
  }

  private updateSeasonalTreesAndPotatoes(tel: SkyTelemetry): void {
    // 1. Update staggered tree canopies (spring blossom -> summer lush -> autumn amber/copper -> bare winter branches)
    if (
      this.canopyInst &&
      (Math.abs(tel.bareFactor - this.lastTreeBare) > 0.004 ||
        Math.abs(tel.autumnColorFactor - this.lastTreeAutumn) > 0.008 ||
        Math.abs(tel.heatFactor - this.lastTreeHeat) > 0.01)
    ) {
      this.lastTreeBare = tel.bareFactor;
      this.lastTreeAutumn = tel.autumnColorFactor;
      this.lastTreeHeat = tel.heatFactor;

      const dummy = this._leafDummy;
      const springCol = this._seasonColA;
      const autumnCol = this._seasonColB;
      const summerCol = this._seasonColC;
      const inst = this.canopyInst;

      for (let i = 0; i < this.canopyLobeData.length; i++) {
        const d = this.canopyLobeData[i];
        // Staggered per-tree drop phase across autumn so NOT all trees shed simultaneously!
        const rawT = Math.max(0, Math.min(1, (tel.bareFactor - d.dropPhase) / 0.36));
        const localBare = rawT * rawT * (3 - 2 * rawT);
        const visScale = Math.max(0.001, 1 - localBare * 0.999);

        dummy.position.copy(d.pos);
        dummy.quaternion.copy(d.quat);
        dummy.scale.set(d.scaleX * visScale, d.scaleY * visScale, d.scaleZ * visScale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        springCol.setHSL(0.95 + d.hueShift, 0.48, 0.87 + (d.lobeIdx - 1) * 0.03);
        summerCol.setHSL(0.27 + d.hueShift * 0.4, 0.42, 0.48 + (d.lobeIdx - 1) * 0.04);
        const autumnHue = 0.04 + Math.abs(Math.sin(i * 0.71 + d.dropPhase * 8)) * 0.08;
        autumnCol.setHSL(autumnHue, 0.72, 0.50 + (d.lobeIdx - 1) * 0.04);

        springCol.lerp(summerCol, tel.heatFactor * 0.72);
        springCol.lerp(autumnCol, tel.autumnColorFactor);
        inst.setColorAt(i, springCol);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }

    // 2. Switch tree fruits smoothly between Spring/Summer/Autumn fruits & Winter citrus (naranjas y limones)
    if (tel.useWinterCitrus !== this.lastUseWinterCitrus) {
      this.lastUseWinterCitrus = tel.useWinterCitrus;
      const nowRealMs = Date.now() + this.serverTimeOffsetMs;
      for (const tr of this.treeColliders) {
        tr.fruitKind = tel.useWinterCitrus ? tr.winterFruitKind : tr.summerFruitKind;
        tr.fruitGroup = tel.useWinterCitrus ? tr.winterFruitGroup : tr.summerFruitGroup;
        const ready = tr.fruitReadyAtMs <= nowRealMs;
        tr.summerFruitGroup.visible = !tel.useWinterCitrus && ready;
        tr.winterFruitGroup.visible = tel.useWinterCitrus && ready;
      }
    }

    // 3. Potatoes grow actively outside deep winter
    if (tel.potatoesActive !== this.lastPotatoesActive) {
      this.lastPotatoesActive = tel.potatoesActive;
      for (const pp of this.potatoPlants) {
        pp.plantGroup.visible = tel.potatoesActive;
      }
    }
  }

  private updateSeasonalWeatherEffects(delta: number, tel: SkyTelemetry): void {
    // Build orthonormal tangent basis around player's spherical up normal
    const up = this.playerUp;
    const tx = this._tangentX;
    const tz = this._tangentZ;
    if (Math.abs(up.y) < 0.85) tx.set(0, 1, 0);
    else tx.set(1, 0, 0);
    tz.crossVectors(up, tx).normalize();
    tx.crossVectors(tz, up).normalize();

    // 1. Falling Autumn Leaves
    if (this.fallingLeafInst) {
      const showLeaves = tel.fallingLeafRate > 0.02;
      this.fallingLeafInst.visible = showLeaves;
      if (showLeaves) {
        const activeCount = Math.floor(this.fallingLeafStates.length * Math.min(1, tel.fallingLeafRate));
        const dummy = this._leafDummy;
        const windDrift = tel.windFactor * 2.2;
        for (let i = 0; i < this.fallingLeafStates.length; i++) {
          if (i >= activeCount) {
            dummy.scale.setScalar(0.0001);
            dummy.position.copy(this.playerPos);
            dummy.updateMatrix();
            this.fallingLeafInst.setMatrixAt(i, dummy.matrix);
            continue;
          }
          const lf = this.fallingLeafStates[i];
          lf.height -= lf.speedDown * delta;
          lf.offsetX += (Math.sin(this.totalElapsed * 1.4 + lf.swayPhase) * lf.swayAmp + windDrift) * delta;
          if (lf.height < 0.05) {
            lf.height = 11.5 + Math.random() * 3.5;
            lf.offsetX = (Math.random() - 0.5) * 38;
            lf.offsetZ = (Math.random() - 0.5) * 38;
          }
          if (lf.offsetX > 19) lf.offsetX -= 38;
          if (lf.offsetX < -19) lf.offsetX += 38;

          dummy.position
            .copy(this.playerPos)
            .addScaledVector(tx, lf.offsetX)
            .addScaledVector(tz, lf.offsetZ)
            .addScaledVector(up, lf.height);
          dummy.rotation.set(
            this.totalElapsed * lf.rotSpeedX + lf.swayPhase,
            this.totalElapsed * lf.rotSpeedY,
            this.totalElapsed * lf.rotSpeedZ,
          );
          dummy.scale.setScalar(lf.scale);
          dummy.updateMatrix();
          this.fallingLeafInst.setMatrixAt(i, dummy.matrix);
        }
        this.fallingLeafInst.instanceMatrix.needsUpdate = true;
      }
    }

    // 2. Slanted Winter Rain & Wind Streaks
    if (this.rainLines && this.rainPosAttr) {
      const showRain = tel.rainFactor > 0.02;
      this.rainLines.visible = showRain;
      if (showRain) {
        const mat = this.rainLines.material as THREE.LineBasicMaterial;
        mat.opacity = 0.16 + tel.rainFactor * 0.42;
        const arr = this.rainPosAttr.array as Float32Array;
        const windSlantX = 1.6 + tel.windFactor * 5.8 + Math.sin(this.totalElapsed * 0.9) * 1.4;
        const windSlantZ = tel.windFactor * 2.1 * Math.cos(this.totalElapsed * 0.6);
        const visibleDrops = Math.floor(this.rainDropSeeds.length * Math.min(1, tel.rainFactor * 1.15));

        for (let i = 0; i < this.rainDropSeeds.length; i++) {
          const b = i * 6;
          if (i >= visibleDrops) {
            arr[b] = arr[b + 1] = arr[b + 2] = 0;
            arr[b + 3] = arr[b + 4] = arr[b + 5] = 0;
            continue;
          }
          const rd = this.rainDropSeeds[i];
          rd.h -= rd.speed * delta;
          rd.ox += windSlantX * delta;
          rd.oz += windSlantZ * delta;
          if (rd.h < -0.5) {
            rd.h = 18 + Math.random() * 4;
            rd.ox = (Math.random() - 0.5) * 44;
            rd.oz = (Math.random() - 0.5) * 44;
          }
          if (rd.ox > 22) rd.ox -= 44;
          if (rd.ox < -22) rd.ox += 44;
          if (rd.oz > 22) rd.oz -= 44;
          if (rd.oz < -22) rd.oz += 44;

          const px = this.playerPos.x + tx.x * rd.ox + tz.x * rd.oz + up.x * rd.h;
          const py = this.playerPos.y + tx.y * rd.ox + tz.y * rd.oz + up.y * rd.h;
          const pz = this.playerPos.z + tx.z * rd.ox + tz.z * rd.oz + up.z * rd.h;

          arr[b] = px;
          arr[b + 1] = py;
          arr[b + 2] = pz;

          const sl = rd.len;
          const dx = -up.x * sl + (tx.x * windSlantX + tz.x * windSlantZ) * 0.045;
          const dy = -up.y * sl + (tx.y * windSlantX + tz.y * windSlantZ) * 0.045;
          const dz = -up.z * sl + (tx.z * windSlantX + tz.z * windSlantZ) * 0.045;
          arr[b + 3] = px + dx;
          arr[b + 4] = py + dy;
          arr[b + 5] = pz + dz;
        }
        this.rainPosAttr.needsUpdate = true;
      }
    }
  }

  private handleWelcome(data: {
    self: SavedPlayerRecord;
    players: PlayerNetState[];
    yarnBalls: YarnBallNetState[];
    droppedItems: DroppedItemState[];
    fruitCooldowns: Record<string, number>;
    potatoCooldowns: Record<string, number>;
    chatHistory: ChatMessage[];
    worldClock: WorldClockState;
    serverTimeOffsetMs: number;
    seesaws: SeesawNetState[];
    swings: SwingNetState[];
    ships: ShipNetState[];
    houses?: HouseDoorNetState[];
    unicorns?: UnicornNetState[];
  }): void {
    this.worldClock = data.worldClock;
    this.serverTimeOffsetMs = data.serverTimeOffsetMs;
    // Union-merge saved friends with permanent local backup so friends are NEVER lost
    const serverFriends = Array.isArray(data.self.friends) ? data.self.friends : [];
    const backupFriends = loadFriendsBackup(this.multiplayer.playerId);
    this.friends = this.mergeFriendLists(serverFriends, backupFriends);
    saveFriendsBackup(this.multiplayer.playerId, this.friends);
    const serverFriendIds = new Set(serverFriends.map((f) => f.playerId));
    if (this.friends.some((f) => !serverFriendIds.has(f.playerId))) {
      this.multiplayer.restoreFriendsBackup(this.friends);
    }

    this.chatMessages = data.chatHistory || [];

    // Monotonic merge for strength & permanent stats so strength NEVER resets
    const sRaw = data.self.stats ? { ...DEFAULT_STATS, ...data.self.stats } : { ...DEFAULT_STATS };
    const bStats = loadStatsBackup(this.multiplayer.playerId);
    const mergedStats: CatStats = {
      ...sRaw,
      energy: Number.isFinite(sRaw.energy) ? Math.max(0, Math.min(100, sRaw.energy)) : 100,
      strength: Math.max(sRaw.strength || 10, Number(bStats?.strength || 10)),
      staminaAdaptation: Math.max(sRaw.staminaAdaptation || 0, Number(bStats?.staminaAdaptation || 0)),
      solisAdaptation: Math.max(sRaw.solisAdaptation || 0, Number(bStats?.solisAdaptation || 0)),
      resistance: Math.max(sRaw.resistance || 0, Number(bStats?.resistance || 0)),
      distanceRunM: Math.max(sRaw.distanceRunM || 0, Number(bStats?.distanceRunM || 0)),
      jumpsCount: Math.max(sRaw.jumpsCount || 0, Math.floor(Number(bStats?.jumpsCount || 0))),
      hillClimbM: Math.max(sRaw.hillClimbM || 0, Number(bStats?.hillClimbM || 0)),
      fightsCount: Math.max(sRaw.fightsCount || 0, Math.floor(Number(bStats?.fightsCount || 0))),
    };
    const statsNeedPush =
      mergedStats.strength > (sRaw.strength || 10) ||
      mergedStats.staminaAdaptation > (sRaw.staminaAdaptation || 0) ||
      (mergedStats.solisAdaptation || 0) > (sRaw.solisAdaptation || 0) ||
      mergedStats.distanceRunM > (sRaw.distanceRunM || 0) ||
      mergedStats.jumpsCount > (sRaw.jumpsCount || 0) ||
      mergedStats.hillClimbM > (sRaw.hillClimbM || 0);
    this.selfStats = mergedStats;
    saveStatsBackup(this.multiplayer.playerId, this.selfStats);
    if (statsNeedPush) {
      this.multiplayer.syncStats(this.selfStats);
    }

    this.heldItem = data.self.heldItem ?? null;
    // Apply authoritative server house states FIRST so exclusive keyOwnerId is known
    const houseKeyOwnerMap = new Map<number, string | null>();
    for (const hs of data.houses || []) {
      houseKeyOwnerMap.set(hs.houseId, hs.keyOwnerId ?? null);
    }
    const serverKeys = Array.isArray(data.self.houseKeys) ? data.self.houseKeys : [];
    const authoritativeKeys = new Set<number>();
    for (const k of serverKeys) {
      const owner = houseKeyOwnerMap.get(k);
      if (!owner || owner === this.multiplayer.playerId) {
        authoritativeKeys.add(k);
      }
    }
    // Check authoritative ownership map from houses snapshot directly
    for (const [hId, owner] of houseKeyOwnerMap) {
      if (owner === this.multiplayer.playerId) authoritativeKeys.add(hId);
      else if (owner && owner !== this.multiplayer.playerId) authoritativeKeys.delete(hId);
    }
    this.ownedHouseKeys = authoritativeKeys;
    saveHouseKeysBackup(this.multiplayer.playerId, Array.from(this.ownedHouseKeys));
    this.lastSavedAt = Date.now();

    // Sync fruit tree & potato regrowth timers respecting active season
    const nowReal = Date.now() + this.serverTimeOffsetMs;
    for (const tr of this.treeColliders) {
      const readyAt = data.fruitCooldowns[String(tr.id)] || 0;
      tr.fruitReadyAtMs = readyAt;
      const ready = readyAt <= nowReal;
      tr.summerFruitGroup.visible = !this.lastTelemetry.useWinterCitrus && ready;
      tr.winterFruitGroup.visible = this.lastTelemetry.useWinterCitrus && ready;
    }
    for (const pp of this.potatoPlants) {
      const readyAt = data.potatoCooldowns[String(pp.id)] || 0;
      pp.readyAtMs = readyAt;
      pp.plantGroup.visible = this.lastTelemetry.potatoesActive;
      pp.tuberGroup.visible = readyAt <= nowReal;
    }

    // Clear and populate persistent dropped world items
    for (const existing of this.droppedWorldItems.values()) {
      this.scene.remove(existing.group);
      this.disposeObject3D(existing.group);
    }
    this.droppedWorldItems.clear();
    for (const item of data.droppedItems) {
      this.spawnDroppedWorldItem(item);
    }

    // Reconcile server DNA with the player's permanently cached local name/gender
    // so entering, leaving, refreshing, or reconnecting NEVER changes the cat's name.
    let reconciledDna: CatDNA = data.self.dna;
    let pushGenderToServer = false;
    let pushNameToServer = false;
    const prevLocalDna = this.localRig?.dna ?? null;
    if (prevLocalDna && prevLocalDna.name) {
      if (!reconciledDna.genderSelected) {
        // Server has not locked a permanent record yet: ALWAYS preserve the player's existing local name
        // (and gender choice if already selected in this or a prior session).
        if (reconciledDna.name !== prevLocalDna.name) {
          reconciledDna = { ...reconciledDna, name: prevLocalDna.name };
          pushNameToServer = true;
        }
        if (prevLocalDna.genderSelected || this.localGenderChosenOffline) {
          reconciledDna = {
            ...reconciledDna,
            gender: prevLocalDna.gender ?? 'female',
            genderSelected: true,
          };
          pushGenderToServer = true;
          pushNameToServer = false; // Sent atomically via preserveName on player:select_gender
        }
      } else if (this.localRenamedOffline) {
        // Player explicitly edited their name while offline before reconnecting
        reconciledDna = { ...reconciledDna, name: prevLocalDna.name };
        pushNameToServer = true;
      }
    }
    this.localRecordFromServer = true;
    this.localGenderChosenOffline = false;
    this.localRenamedOffline = false;

    const reconciledRecord: SavedPlayerRecord = {
      ...data.self,
      dna: reconciledDna,
      stats: this.selfStats,
      friends: this.friends,
      heldItem: this.heldItem,
      lastSeen: Date.now(),
    };
    this.spawnLocalCatFromRecord(reconciledRecord, true);
    saveLocalPlayerRecord(this.multiplayer.playerId, reconciledRecord, true);

    if (pushGenderToServer && reconciledDna.gender) {
      this.multiplayer.selectGender(reconciledDna.gender, reconciledDna.name);
    } else if (pushNameToServer) {
      this.multiplayer.rename(reconciledDna.name);
    }

    // Sync yarn balls from authoritative server snapshot
    for (const yb of data.yarnBalls) {
      const entity = this.yarnEntities.get(yb.id);
      if (entity) {
        entity.pos.set(yb.pos.x, yb.pos.y, yb.pos.z);
        entity.vel.set(yb.vel.x, yb.vel.y, yb.vel.z);
        entity.quat.set(yb.quat.x, yb.quat.y, yb.quat.z, yb.quat.w);
      }
    }

    // Sync seesaws, swings & open-top hover-ships from authoritative server snapshot
    this.activeSeesawRide = null;
    this.activeSwingRide = null;
    this.activeSlideRide = null;
    this.activeShipRide = null;
    this.activeUnicornRideId = null;
    this.unicornRideSpeed = 0;
    this.shipThrustUp = false;
    this.shipThrustDown = false;
    this.standingOnShipId = null;
    for (const ss of data.seesaws || []) {
      const ent = this.seesawEntities.get(ss.id);
      if (ent) {
        ent.state = ss;
        ent.displayAngle = ss.angle;
        ent.displayAngVel = ss.angularVel;
        ent.displayRockPhase = ss.rockPhase;
        ent.hasServerState = true;
        ent.model.beamPivot.rotation.z = -ss.angle;
        ent.model.group.updateMatrixWorld(true);
      }
    }
    for (const sw of data.swings || []) {
      const ent = this.swingEntities.get(sw.id);
      if (ent) {
        ent.state = sw;
        ent.displayAngles = [...sw.angles];
        ent.displayAngVels = [...sw.angVels];
        ent.hasServerState = true;
        sw.angles.forEach((ang, idx) => {
          ent.model.pivots[idx].rotation.x = ang;
        });
        ent.model.group.updateMatrixWorld(true);
      }
    }
    for (const sh of data.ships || []) {
      const ent = this.shipEntities.get(sh.id);
      if (ent) {
        ent.pos.set(sh.pos.x, sh.pos.y, sh.pos.z);
        ent.prevPos.copy(ent.pos);
        ent.targetPos.copy(ent.pos);
        ent.quat.set(sh.quat.x, sh.quat.y, sh.quat.z, sh.quat.w);
        ent.prevQuat.copy(ent.quat);
        ent.targetQuat.copy(ent.quat);
        ent.invQuat.copy(ent.quat).invert();
        ent.invPrevQuat.copy(ent.invQuat);
        ent.vel.set(sh.vel.x, sh.vel.y, sh.vel.z);
        ent.seats = sh.seats.length === 7 ? [...sh.seats] : [null, null, null, null, null, null, null];
        ent.thrustUp = Boolean(sh.thrustUp);
        ent.thrustDown = Boolean(sh.thrustDown);
        ent.isInSpace = Boolean(sh.isInSpace);
        ent.model.group.position.copy(ent.pos);
        ent.model.group.quaternion.copy(ent.quat);
        ent.model.group.updateMatrixWorld(true);
      }
    }
    for (const hs of data.houses || []) {
      const hEnt = this.houseEntities.get(hs.houseId);
      if (hEnt) {
        hEnt.state = { ...hs };
        hEnt.frontAngle = hs.frontOpen ? -Math.PI * 0.54 : 0;
        hEnt.leftAngle = hs.roomLeftOpen ? -Math.PI * 0.52 : 0;
        hEnt.rightAngle = hs.roomRightOpen ? Math.PI * 0.52 : 0;
        hEnt.boltX = hs.frontLocked ? HOUSE_DOOR_W - 0.16 : HOUSE_DOOR_W - 0.36;
        hEnt.model.frontDoorPivot.rotation.y = hEnt.frontAngle;
        hEnt.model.leftDoorPivot.rotation.y = hEnt.leftAngle;
        hEnt.model.rightDoorPivot.rotation.y = hEnt.rightAngle;
        hEnt.model.latchBoltMesh.position.x = hEnt.boltX;
        hEnt.model.keyHangGroup.visible = !hs.keyOwnerId;
      }
    }
    if (Array.isArray(data.unicorns) && data.unicorns.length > 0) {
      this.handleUnicornsSync(data.unicorns);
    }

    // Spawn all currently connected remote players (idempotent!)
    for (const p of data.players) {
      if (p.playerId === this.multiplayer.playerId) continue;
      this.handlePlayerJoined(p);
    }

    this.onToast(`Bienvenido, ${data.self.dna.name}. Tu gato único está guardado automáticamente.`);
    this.emitHudSnapshot(true);
  }

  private handlePlayerJoined(p: PlayerNetState): void {
    if (p.playerId === this.multiplayer.playerId) return;
    if (this.remotePlayers.has(p.playerId)) return; // idempotent guard!

    const rig = buildUniqueCatRig(p.dna, this.contactShadowTex, this.maxAnisotropy, false);
    rig.animState.growthScale = computeCatGrowthScale(
      p.dna.bornAt,
      p.dna.isBabyStart,
      Date.now() + this.serverTimeOffsetMs,
      p.stats?.strength || 0,
    );
    setCatHeldItem(rig, p.heldItem ?? null);
    const pos = new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z);
    const quat = new THREE.Quaternion(p.quat.x, p.quat.y, p.quat.z, p.quat.w);
    rig.root.position.copy(pos);
    rig.root.quaternion.copy(quat);
    this.scene.add(rig.root);

    this.remotePlayers.set(p.playerId, {
      playerId: p.playerId,
      rig,
      targetPos: pos.clone(),
      targetQuat: quat.clone(),
      currentPos: pos.clone(),
      currentQuat: quat.clone(),
      vel: new THREE.Vector3(p.vel.x, p.vel.y, p.vel.z),
      speed: p.speed,
      isGrounded: p.isGrounded,
      isRunning: p.isRunning,
      isRagdoll: p.isRagdoll,
      isClimbingTree: Boolean(p.isClimbingTree),
      isFainted: Boolean(p.isFainted),
      isSitting: Boolean(p.isSitting),
      isSliding: Boolean(p.isSliding),
      climbPhase: 0,
      emote: p.emote,
      emoteTimeLeft: p.emoteTimeLeft,
      surface: p.surface,
      heldItem: p.heldItem ?? null,
      stats: p.stats,
      lastServerTime: performance.now(),
    });
    this.emitHudSnapshot(true);
  }

  private handlePlayerMoved(p: Omit<PlayerNetState, 'dna'>): void {
    const rp = this.remotePlayers.get(p.playerId);
    if (!rp) {
      // Self-heal instantly if a packet arrived for a player whose join event was missed!
      const nowMs = performance.now();
      if (nowMs - this.lastRosterRequestMs > 900) {
        this.lastRosterRequestMs = nowMs;
        this.multiplayer.requestRoster();
      }
      return;
    }
    rp.targetPos.set(p.pos.x, p.pos.y, p.pos.z);
    rp.targetQuat.set(p.quat.x, p.quat.y, p.quat.z, p.quat.w);
    rp.vel.set(p.vel.x, p.vel.y, p.vel.z);
    rp.speed = p.speed;
    rp.isGrounded = p.isGrounded;
    rp.isRunning = p.isRunning;
    rp.isRagdoll = p.isRagdoll;
    rp.isClimbingTree = Boolean(p.isClimbingTree);
    rp.isFainted = Boolean(p.isFainted);
    rp.isSitting = Boolean(p.isSitting);
    rp.isSliding = Boolean(p.isSliding);
    rp.emote = p.emote;
    rp.emoteTimeLeft = p.emoteTimeLeft;
    rp.surface = p.surface;
    rp.lastServerTime = performance.now();
  }

  private handlePlayerRoster(players: PlayerNetState[]): void {
    const presentIds = new Set<string>();
    for (const p of players) {
      if (p.playerId === this.multiplayer.playerId) continue;
      presentIds.add(p.playerId);
      if (!this.remotePlayers.has(p.playerId)) {
        this.handlePlayerJoined(p);
      } else {
        this.handlePlayerMoved(p);
      }
    }
    for (const id of Array.from(this.remotePlayers.keys())) {
      if (!presentIds.has(id)) {
        this.handlePlayerLeft(id);
      }
    }
  }

  private handlePlayerLeft(playerId: string): void {
    const rp = this.remotePlayers.get(playerId);
    if (!rp) return;
    this.scene.remove(rp.rig.root);
    disposeCatRig(rp.rig);
    this.remotePlayers.delete(playerId);
    this.emitHudSnapshot(true);
  }

  private handlePlayerGenderUpdated(playerId: string, dna: CatDNA): void {
    if (playerId === this.multiplayer.playerId) {
      const wasUnselected = Boolean(this.localRig && !this.localRig.dna.genderSelected);
      if (this.localRig) {
        const prevPos = this.localRig.root.position.clone();
        const prevQuat = this.localRig.root.quaternion.clone();
        this.scene.remove(this.localRig.root);
        disposeCatRig(this.localRig);
        this.localRig = buildUniqueCatRig(dna, this.contactShadowTex, this.maxAnisotropy, true);
        this.localRig.animState.growthScale = computeCatGrowthScale(
          dna.bornAt,
          dna.isBabyStart,
          Date.now() + this.serverTimeOffsetMs,
          this.selfStats.strength,
        );
        setCatHeldItem(this.localRig, this.heldItem);
        this.localRig.root.position.copy(prevPos);
        this.localRig.root.quaternion.copy(prevQuat);
        this.scene.add(this.localRig.root);
      }
      this.persistLocalRecord();
      if (wasUnselected && dna.genderSelected) {
        this.audio.playUniqueMeow(dna.voice, 1.0, dna.gender ?? 'female', dna.patternSeed);
        if (this.localRig) {
          triggerCatMeowAnimation(this.localRig, dna.voice.durationSec);
        }
        this.onToast(
          dna.gender === 'male'
            ? `¡Bienvenido, ${dna.name}! Guardado permanentemente.`
            : `¡Bienvenida, ${dna.name}! Guardado permanentemente.`,
        );
      }
      this.emitHudSnapshot(true);
      return;
    }

    const rp = this.remotePlayers.get(playerId);
    if (!rp) return;
    const prevPos = rp.rig.root.position.clone();
    const prevQuat = rp.rig.root.quaternion.clone();
    this.scene.remove(rp.rig.root);
    disposeCatRig(rp.rig);
    rp.rig = buildUniqueCatRig(dna, this.contactShadowTex, this.maxAnisotropy, false);
    rp.rig.animState.growthScale = computeCatGrowthScale(
      dna.bornAt,
      dna.isBabyStart,
      Date.now() + this.serverTimeOffsetMs,
      rp.stats?.strength || 0,
    );
    setCatHeldItem(rp.rig, rp.heldItem);
    rp.rig.root.position.copy(prevPos);
    rp.rig.root.quaternion.copy(prevQuat);
    this.scene.add(rp.rig.root);
    this.emitHudSnapshot(true);
  }

  private handlePlayerRenamed(playerId: string, name: string): void {
    const clean = name.trim().slice(0, 18);
    if (!clean) return;
    if (playerId === this.multiplayer.playerId) {
      if (this.localRig) {
        this.localRig.dna.name = clean;
        updateCatNametag(this.localRig, clean, this.localRig.dna.colors.primary);
        this.persistLocalRecord();
      }
    } else {
      const rp = this.remotePlayers.get(playerId);
      if (rp) {
        rp.rig.dna.name = clean;
        updateCatNametag(rp.rig, clean, rp.rig.dna.colors.primary);
      }
    }
    let friendChanged = false;
    for (const f of this.friends) {
      if (f.playerId === playerId && f.name !== clean) {
        f.name = clean;
        friendChanged = true;
      }
    }
    if (friendChanged) {
      saveFriendsBackup(this.multiplayer.playerId, this.friends);
    }
    this.emitHudSnapshot(true);
  }

  private handlePlayerHeldChanged(playerId: string, item: HeldItemState | null): void {
    if (playerId === this.multiplayer.playerId) {
      this.heldItem = item;
      if (this.localRig) setCatHeldItem(this.localRig, item);
      this.emitHudSnapshot(true);
      return;
    }
    const rp = this.remotePlayers.get(playerId);
    if (rp) {
      rp.heldItem = item;
      setCatHeldItem(rp.rig, item);
    }
  }

  private handlePlayerStatsUpdated(stats: CatStats): void {
    const prev = this.selfStats;
    this.selfStats = {
      ...DEFAULT_STATS,
      ...stats,
      energy: Number.isFinite(stats.energy) ? Math.max(0, Math.min(100, stats.energy)) : prev.energy,
      strength: Math.max(prev.strength, stats.strength ?? DEFAULT_STATS.strength),
      staminaAdaptation: Math.max(prev.staminaAdaptation, stats.staminaAdaptation ?? 0),
      solisAdaptation: Math.max(prev.solisAdaptation ?? 0, stats.solisAdaptation ?? 0),
      resistance: Math.max(prev.resistance ?? 0, stats.resistance ?? 0),
      distanceRunM: Math.max(prev.distanceRunM, stats.distanceRunM ?? 0),
      jumpsCount: Math.max(prev.jumpsCount, stats.jumpsCount ?? 0),
      hillClimbM: Math.max(prev.hillClimbM, stats.hillClimbM ?? 0),
      fightsCount: Math.max(prev.fightsCount ?? 0, stats.fightsCount ?? 0),
    };
    saveStatsBackup(this.multiplayer.playerId, this.selfStats);
    this.statsDirty = false;
    this.emitHudSnapshot(true);
  }

  private mergeFriendLists(base: FriendEntry[], extra: FriendEntry[]): FriendEntry[] {
    const map = new Map<string, FriendEntry>();
    for (const list of [base, extra]) {
      for (const f of list) {
        if (!f || !f.playerId || f.playerId === this.multiplayer.playerId) continue;
        const existing = map.get(f.playerId);
        if (!existing) {
          map.set(f.playerId, { ...f });
        } else {
          map.set(f.playerId, {
            playerId: f.playerId,
            name: f.name || existing.name,
            primaryColor: f.primaryColor || existing.primaryColor,
            addedAt: Math.min(existing.addedAt || Date.now(), f.addedAt || Date.now()),
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
  }

  private handleCombatSwung(payload: {
    attackerId: string;
    pos: Vec3Tuple;
    voice: CatVoiceDNA;
    gender?: CatGender;
    patternSeed?: number;
    isAngryHiss: boolean;
  }): void {
    if (payload.attackerId === this.multiplayer.playerId) return; // Already played optimistically locally
    const rp = this.remotePlayers.get(payload.attackerId);
    if (rp) {
      rp.rig.animState.scratchTimer = rp.rig.animState.scratchDuration;
      rp.rig.animState.angryTimer = 1.8;
      rp.rig.animState.meowMouthTimer = 0.48;
      updateCatChatBubble(rp.rig, '¡Fsss!', 1400);
    }
    const dist = Math.hypot(
      payload.pos.x - this.playerPos.x,
      payload.pos.y - this.playerPos.y,
      payload.pos.z - this.playerPos.z,
    );
    const atten = Math.max(0, 1 - dist / 65);
    if (atten > 0.04) {
      this.audio.playAngryMeow(
        payload.voice,
        atten * 0.9,
        payload.gender ?? 'female',
        payload.patternSeed ?? 0,
        payload.isAngryHiss,
      );
    }
  }

  private handleCombatHit(payload: {
    attackerId: string;
    targetId: string;
    attackerPos: Vec3Tuple;
    targetPos: Vec3Tuple;
    knockDir: Vec3Tuple;
    knockStrength: number;
    knockedDown: boolean;
    fainted: boolean;
    faintDurationMs: number;
    damage: number;
    advantage: number;
    attackerStats: CatStats;
    targetStats: CatStats;
    attackerVoice: CatVoiceDNA;
    targetVoice: CatVoiceDNA;
    attackerGender?: CatGender;
    targetGender?: CatGender;
    attackerSeed?: number;
    targetSeed?: number;
  }): void {
    const dist = Math.hypot(
      payload.targetPos.x - this.playerPos.x,
      payload.targetPos.y - this.playerPos.y,
      payload.targetPos.z - this.playerPos.z,
    );
    const atten = Math.max(0, 1 - dist / 46);
    if (atten > 0.05) {
      this.audio.playScratchImpact(atten * (0.75 + Math.min(0.6, payload.advantage * 0.25)));
    }

    const isSelfAttacker = payload.attackerId === this.multiplayer.playerId;
    const isSelfTarget = payload.targetId === this.multiplayer.playerId;

    if (isSelfAttacker) {
      this.selfStats = { ...DEFAULT_STATS, ...payload.attackerStats };
      this.statsDirty = false;
      if (this.localRig) {
        this.localRig.animState.angryTimer = 2.0;
      }
      if (payload.fainted) {
        this.onToast('¡Lo dejaste desmayado! +0.14 fuerza y +0.18 resistencia.');
      } else if (payload.knockedDown) {
        this.onToast(`¡Gran zarpazo! Lo tiraste (+0.18 resistencia).`);
      }
    }

    if (isSelfTarget) {
      this.selfStats = { ...DEFAULT_STATS, ...payload.targetStats };
      this.statsDirty = false;
      const kd = this._v1.set(payload.knockDir.x, payload.knockDir.y, payload.knockDir.z);
      if (kd.lengthSq() > 0.01) kd.normalize();
      this.playerVel.addScaledVector(kd, payload.knockStrength);
      this.playerVel.addScaledVector(this.playerUp, payload.knockedDown ? 5.6 : 2.8);
      this.isGrounded = false;
      if (this.climbState) this.climbState = null;

      if (this.localRig) {
        this.localRig.animState.angryTimer = 2.2;
        this.audio.playAngryMeow(
          payload.targetVoice,
          0.95,
          payload.targetGender ?? 'female',
          payload.targetSeed ?? 0,
          false,
        );
      }

      if (payload.fainted) {
        this.faintTimeLeft = Math.max(4, payload.faintDurationMs / 1000);
        this.isRagdoll = false;
        this.onToast(`¡Te desmayaste! Recuperándote lentamente (+0.36 resistencia).`);
      } else if (payload.knockedDown) {
        this.isRagdoll = true;
        this.ragdollRecoverTimer = 1.65;
        this.onToast('¡Te tumbaron de un zarpazo! (+0.36 resistencia).');
      } else {
        this.onToast(`¡Te rajuñaron! Resistencia +0.36.`);
      }
      this.emitHudSnapshot(true);
    }

    const rpAtk = this.remotePlayers.get(payload.attackerId);
    if (rpAtk) {
      rpAtk.stats = payload.attackerStats;
      rpAtk.rig.animState.angryTimer = 2.0;
    }
    const rpDef = this.remotePlayers.get(payload.targetId);
    if (rpDef) {
      rpDef.stats = payload.targetStats;
      rpDef.rig.animState.angryTimer = 2.0;
      if (payload.fainted) rpDef.isFainted = true;
      else if (payload.knockedDown) rpDef.isRagdoll = true;
      if (!isSelfTarget && atten > 0.04) {
        this.audio.playAngryMeow(
          payload.targetVoice,
          atten * 0.9,
          payload.targetGender ?? 'female',
          payload.targetSeed ?? 0,
          false,
        );
      }
    }
  }

  private handleFruitPlucked(treeId: number, readyAtMs: number): void {
    const tr = this.treeColliders.find((t) => t.id === treeId);
    if (tr) {
      tr.fruitReadyAtMs = readyAtMs;
      tr.summerFruitGroup.visible = false;
      tr.winterFruitGroup.visible = false;
    }
  }

  private handlePotatoPicked(plantId: number, readyAtMs: number): void {
    const pp = this.potatoPlants.find((p) => p.id === plantId);
    if (pp) {
      pp.readyAtMs = readyAtMs;
      pp.tuberGroup.visible = false;
    }
  }

  private handleItemDropped(item: DroppedItemState): void {
    this.spawnDroppedWorldItem(item);
  }

  private handleItemRemoved(itemId: string): void {
    const existing = this.droppedWorldItems.get(itemId);
    if (!existing) return;
    this.scene.remove(existing.group);
    this.disposeObject3D(existing.group);
    this.droppedWorldItems.delete(itemId);
  }

  private disposeObject3D(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
        else mat.dispose();
      }
    });
  }

  private spawnDroppedWorldItem(item: DroppedItemState): void {
    if (this.droppedWorldItems.has(item.id)) return;
    const dir = new THREE.Vector3(item.dir.x, item.dir.y, item.dir.z).normalize();
    const surfR = getPlanetSurfaceRadius(dir.x, dir.y, dir.z);

    const group = new THREE.Group();
    group.position.copy(dir).multiplyScalar(surfR);
    group.quaternion.setFromUnitVectors(this._worldUpConst, dir);

    const shadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    shadow.position.y = 0.03;
    group.add(shadow);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7f38, roughness: 0.68, side: THREE.DoubleSide });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4e3522, roughness: 0.86 });

    if (item.itemType === 'potato') {
      const pGeo = new THREE.SphereGeometry(0.24, 12, 10);
      pGeo.scale(1.36, 0.84, 0.95);
      const pMesh = new THREE.Mesh(pGeo, new THREE.MeshStandardMaterial({ color: 0xb0844f, roughness: 0.90 }));
      pMesh.position.y = 0.20;
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      group.add(pMesh);
    } else if (item.fruitKind === 'cherry') {
      const cMat = new THREE.MeshStandardMaterial({ color: 0xc9253f, roughness: 0.24, metalness: 0.06 });
      for (const side of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), cMat);
        b.position.set(side * 0.14, 0.16, 0);
        b.castShadow = true;
        group.add(b);
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 5), stemMat);
        st.position.set(side * 0.07, 0.30, 0);
        st.rotation.z = side * 0.42;
        group.add(st);
      }
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.10, 7, 5), leafMat);
      leaf.scale.set(1.5, 0.22, 0.68);
      leaf.position.set(0.08, 0.40, 0.01);
      group.add(leaf);
    } else if (item.fruitKind === 'plum') {
      const pl = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x6f2d73, roughness: 0.34, metalness: 0.05 }),
      );
      pl.scale.set(0.95, 1.12, 0.95);
      pl.position.y = 0.23;
      pl.castShadow = true;
      group.add(pl);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 5), stemMat);
      st.position.y = 0.48;
      group.add(st);
    } else if (item.fruitKind === 'orange') {
      const or = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf47b20, roughness: 0.54, metalness: 0.02 }),
      );
      or.scale.set(1.04, 0.96, 1.04);
      or.position.y = 0.22;
      or.castShadow = true;
      group.add(or);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 5), leafMat);
      leaf.scale.set(1.4, 0.22, 0.68);
      leaf.position.set(0.10, 0.42, 0.01);
      leaf.rotation.z = 0.38;
      group.add(leaf);
    } else if (item.fruitKind === 'lemon') {
      const lm = new THREE.Mesh(
        new THREE.SphereGeometry(0.19, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf2d130, roughness: 0.50, metalness: 0.02 }),
      );
      lm.scale.set(1.26, 0.88, 0.88);
      lm.position.y = 0.19;
      lm.castShadow = true;
      group.add(lm);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.10, 7, 5), leafMat);
      leaf.scale.set(1.35, 0.22, 0.64);
      leaf.position.set(-0.08, 0.34, 0.01);
      leaf.rotation.z = -0.36;
      group.add(leaf);
    } else {
      const pe = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf28d57, roughness: 0.44, metalness: 0.02 }),
      );
      pe.scale.set(1.06, 0.95, 1.0);
      pe.position.y = 0.21;
      pe.castShadow = true;
      group.add(pe);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 5), leafMat);
      leaf.scale.set(1.4, 0.22, 0.68);
      leaf.position.set(0.10, 0.42, 0.01);
      leaf.rotation.z = 0.42;
      group.add(leaf);
    }

    this.scene.add(group);
    this.droppedWorldItems.set(item.id, { data: item, group });
  }

  private handlePlayerMeowed(
    playerId: string,
    pos: Vec3Tuple,
    voice: CatVoiceDNA,
    gender?: CatGender,
    patternSeed?: number,
  ): void {
    if (playerId === this.multiplayer.playerId) return; // Already played immediately locally
    const dist = Math.hypot(
      pos.x - this.playerPos.x,
      pos.y - this.playerPos.y,
      pos.z - this.playerPos.z,
    );
    const atten = Math.max(0, 1 - dist / 65);
    const rp = this.remotePlayers.get(playerId);
    const g = gender ?? rp?.rig.dna.gender ?? 'female';
    const s = patternSeed ?? rp?.rig.dna.patternSeed ?? 0;
    if (atten > 0.04) {
      this.audio.playUniqueMeow(voice, atten * 0.9, g, s);
    }
    if (rp) {
      triggerCatMeowAnimation(rp.rig, voice.durationSec);
      updateCatChatBubble(rp.rig, '¡Miau!', 2400);
    }
  }

  private handleChatMessage(msg: ChatMessage): void {
    this.chatMessages = [...this.chatMessages.slice(-49), msg];
    if (msg.playerId === this.multiplayer.playerId && this.localRig) {
      updateCatChatBubble(this.localRig, msg.text, 4500);
    } else {
      const rp = this.remotePlayers.get(msg.playerId);
      if (rp) updateCatChatBubble(rp.rig, msg.text, 4500);
    }
    this.emitHudSnapshot(true);
  }

  private handleYarnUpdated(ball: YarnBallNetState): void {
    const entity = this.yarnEntities.get(ball.id);
    if (!entity) return;
    entity.pos.set(ball.pos.x, ball.pos.y, ball.pos.z);
    entity.vel.set(ball.vel.x, ball.vel.y, ball.vel.z);
    entity.quat.set(ball.quat.x, ball.quat.y, ball.quat.z, ball.quat.w);
  }

  private handleSeesawUpdated(ss: SeesawNetState): void {
    const ent = this.seesawEntities.get(ss.id);
    if (!ent) return;
    ent.state = ss;
    ent.hasServerState = true;
    if (this.activeSeesawRide && this.activeSeesawRide.id === ss.id) {
      const seatArr = this.activeSeesawRide.side === 'A' ? ss.seatsA : ss.seatsB;
      if (seatArr[this.activeSeesawRide.seatIdx] !== this.multiplayer.playerId) {
        this.activeSeesawRide = null;
      }
      this.emitHudSnapshot(true);
    }
  }

  private handleSwingUpdated(sw: SwingNetState): void {
    const ent = this.swingEntities.get(sw.id);
    if (!ent) return;
    ent.state = sw;
    ent.hasServerState = true;

    if (this.activeSwingRide && this.activeSwingRide.id === sw.id) {
      const gIdx = this.activeSwingRide.level * 3 + this.activeSwingRide.seatIdx;
      if (sw.seats[gIdx] !== this.multiplayer.playerId) {
        this.activeSwingRide = null;
        this.swingPumpHeld = false;
        this.emitHudSnapshot(true);
      }
    }
  }

  private handlePlaygroundSeatResult(res: {
    ok: boolean;
    kind: 'seesaw' | 'swing';
    id: number;
    side?: 'A' | 'B';
    seatIdx?: number;
    level?: 0 | 1 | 2;
    message?: string;
  }): void {
    if (!res.ok) {
      if (res.message) this.onToast(res.message);
      this.emitHudSnapshot(true);
      return;
    }
    if (res.kind === 'seesaw' && res.side && typeof res.seatIdx === 'number') {
      this.activeSwingRide = null;
      this.activeSlideRide = null;
      this.activeTrampolineIdx = null;
      this.isRagdoll = false;
      this.activeSeesawRide = { id: res.id, side: res.side, seatIdx: res.seatIdx };
      this.audio.playJump(false);
    } else if (res.kind === 'swing' && typeof res.level === 'number' && typeof res.seatIdx === 'number') {
      this.activeSeesawRide = null;
      this.activeSlideRide = null;
      this.activeTrampolineIdx = null;
      this.isRagdoll = false;
      this.activeSwingRide = { id: res.id, level: res.level, seatIdx: res.seatIdx };
      const ent = this.swingEntities.get(res.id);
      if (ent) {
        const gIdx = res.level * 3 + res.seatIdx;
        if (Math.abs(ent.displayAngVels[gIdx]) < 0.45) {
          ent.displayAngVels[gIdx] = ent.state.angVels[gIdx] || -1.15;
        }
        // Frame camera cleanly behind the cat looking forward along the swing direction
        const swingFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(ent.quat);
        this.reorthogonalizeTangent(swingFwd, ent.dir);
        this.camForwardBasis.copy(swingFwd);
        this.camPitch = Math.max(0.14, Math.min(0.32, this.camPitch));
      }
      this.audio.playJump(false);
    }
    this.emitHudSnapshot(true);
  }

  private handleShipUpdated(sh: ShipNetState): void {
    const ent = this.shipEntities.get(sh.id);
    if (!ent) return;
    ent.seats = sh.seats.length === 7 ? [...sh.seats] : [null, null, null, null, null, null, null];
    ent.isInSpace = Boolean(sh.isInSpace);

    const isDriver = Boolean(this.activeShipRide && this.activeShipRide.id === sh.id && this.activeShipRide.isDriver);
    if (!isDriver) {
      ent.targetPos.set(sh.pos.x, sh.pos.y, sh.pos.z);
      ent.targetQuat.set(sh.quat.x, sh.quat.y, sh.quat.z, sh.quat.w);
      ent.vel.set(sh.vel.x, sh.vel.y, sh.vel.z);
      ent.thrustUp = Boolean(sh.thrustUp);
      ent.thrustDown = Boolean(sh.thrustDown);
      if (ent.pos.distanceTo(ent.targetPos) > 18) {
        ent.pos.copy(ent.targetPos);
        ent.prevPos.copy(ent.targetPos);
        ent.quat.copy(ent.targetQuat);
        ent.prevQuat.copy(ent.targetQuat);
        ent.invQuat.copy(ent.quat).invert();
        ent.invPrevQuat.copy(ent.invQuat);
      }
    }

    if (this.activeShipRide && this.activeShipRide.id === sh.id) {
      if (ent.seats[this.activeShipRide.seatIdx] !== this.multiplayer.playerId) {
        this.activeShipRide = null;
        this.shipThrustUp = false;
        this.shipThrustDown = false;
      }
      this.emitHudSnapshot(true);
    }
  }

  private handleShipSeatResult(res: {
    ok: boolean;
    shipId: number;
    seatIdx?: number;
    message?: string;
  }): void {
    if (!res.ok) {
      if (res.message) this.onToast(res.message);
      this.emitHudSnapshot(true);
      return;
    }
    if (typeof res.seatIdx !== 'number') return;
    const ent = this.shipEntities.get(res.shipId);
    if (!ent) return;
    this.activeSeesawRide = null;
    this.activeSwingRide = null;
    this.activeSlideRide = null;
    this.climbState = null;
    this.activeTrampolineIdx = null;
    this.standingOnShipId = null;
    this.isRagdoll = false;
    this.shipThrustUp = false;
    this.shipThrustDown = false;

    const isDriver = res.seatIdx === 6;
    this.activeShipRide = { id: res.shipId, seatIdx: res.seatIdx, isDriver };
    ent.seats[res.seatIdx] = this.multiplayer.playerId;

    // Frame camera gently behind the ship facing forward!
    const shipFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(ent.quat);
    const shipUp = ent.pos.clone().normalize();
    this.reorthogonalizeTangent(shipFwd, shipUp);
    this.camForwardBasis.copy(shipFwd);
    this.camPitch = Math.max(0.24, Math.min(0.46, this.camPitch));

    this.audio.playJump(false);
    this.onToast(
      isDriver
        ? 'Estás en el asiento del conductor. Usa Subir, Bajar y el joystick.'
        : 'Te sentaste en la nave.',
    );
    this.emitHudSnapshot(true);
  }

  private reorthogonalizeTangent(vec: THREE.Vector3, up: THREE.Vector3): void {
    const d = vec.dot(up);
    vec.addScaledVector(up, -d);
    if (vec.lengthSq() < 1e-6) {
      // Fallback tangent
      if (Math.abs(up.y) < 0.9) vec.set(0, 1, 0);
      else vec.set(1, 0, 0);
      vec.addScaledVector(up, -vec.dot(up));
    }
    vec.normalize();
  }

  private getSharedWorldElapsedSec(): number {
    const serverNow = Date.now() + this.serverTimeOffsetMs;
    return Math.max(0, (serverNow - this.worldClock.serverStartEpochMs) / 1000);
  }

  private buildOrientationFromUpForward(outQuat: THREE.Quaternion, up: THREE.Vector3, forward: THREE.Vector3): void {
    this._right.crossVectors(up, forward).normalize();
    const fOrtho = this._v5.crossVectors(this._right, up).normalize();
    this._mat4.makeBasis(this._right, up, fOrtho);
    outQuat.setFromRotationMatrix(this._mat4);
  }

  /**
   * Computes exact ground surface radius directly below a world direction,
   * accounting for terrain elevation, trampolines, tower platforms, and
   * dual-slide tower 3-flight switchback stairs & flat top decks!
   */
  private handleHouseUpdated(hs: HouseDoorNetState): void {
    const h = this.houseEntities.get(hs.houseId);
    if (!h) return;
    const prevFrontOpen = h.state.frontOpen;
    const prevLocked = h.state.frontLocked;
    const prevLeft = h.state.roomLeftOpen;
    const prevRight = h.state.roomRightOpen;
    const prevOwner = h.state.keyOwnerId ?? null;
    const nextOwner = hs.keyOwnerId ?? null;
    h.state = { ...hs, keyOwnerId: nextOwner };
    h.model.keyHangGroup.visible = !nextOwner;

    // Keep local ownedHouseKeys strictly synchronized with exclusive server owner
    if (nextOwner !== prevOwner) {
      if (nextOwner === this.multiplayer.playerId) {
        this.ownedHouseKeys.add(hs.houseId);
      } else {
        this.ownedHouseKeys.delete(hs.houseId);
      }
      saveHouseKeysBackup(this.multiplayer.playerId, Array.from(this.ownedHouseKeys));
      this.emitHudSnapshot(true);
    }

    const near = this.activePlanet === 'main' && this.playerPos.distanceToSquared(h.basePos) < 48 * 48;
    if (near) {
      const nowMs = performance.now();
      const canSfx = nowMs - this.lastHouseDoorSfxMs > 120;
      if (hs.frontLocked !== prevLocked) {
        if (canSfx) {
          this.lastHouseDoorSfxMs = nowMs;
          this.audio.playLatchToggle(hs.frontLocked);
        }
      } else if (hs.frontOpen !== prevFrontOpen) {
        if (canSfx) {
          this.lastHouseDoorSfxMs = nowMs;
          this.audio.playDoorToggle(hs.frontOpen);
        }
      } else if (hs.roomLeftOpen !== prevLeft) {
        if (canSfx) {
          this.lastHouseDoorSfxMs = nowMs;
          this.audio.playDoorToggle(hs.roomLeftOpen);
        }
      } else if (hs.roomRightOpen !== prevRight) {
        if (canSfx) {
          this.lastHouseDoorSfxMs = nowMs;
          this.audio.playDoorToggle(hs.roomRightOpen);
        }
      }
      this.emitHudSnapshot(true);
    }
  }

  private handleHouseKeysUpdated(keys: number[]): void {
    this.ownedHouseKeys = new Set(keys);
    saveHouseKeysBackup(this.multiplayer.playerId, Array.from(this.ownedHouseKeys));
    for (const h of this.houseEntities.values()) {
      h.model.keyHangGroup.visible = !h.state.keyOwnerId;
    }
    this.persistLocalRecord();
    this.emitHudSnapshot(true);
  }

  private sampleGroundAt(
    dir: THREE.Vector3,
    actorRadialHeight: number,
  ): { radius: number; surface: SurfaceType; onSlideDeck?: boolean; shipId?: number } {
    const terrainR = this.getActiveSurfaceRadius(dir.x, dir.y, dir.z);
    let bestR = terrainR;
    let bestSurface: SurfaceType =
      this.activePlanet === 'ember'
        ? getPlanet2SurfaceTypeAt(dir.x, dir.y, dir.z)
        : getSurfaceTypeAt(dir.x, dir.y, dir.z);
    let onSlideDeck = false;
    let shipId: number | undefined;

    if (this.activePlanet === 'main') {
    // Check trampolines (solid top surface — prevent walking underneath or clipping through legs)
    for (const tr of this.trampolineColliders) {
      const dot = dir.dot(tr.dir);
      if (dot < 0.996) continue;
      const arc = Math.acos(Math.min(1, dot)) * PLANET_RADIUS;
      if (arc < tr.radius * 1.02 && actorRadialHeight >= tr.baseRadius - 0.35) {
        const dynSurf = tr.surfaceRadius - tr.deflection * 0.85;
        if (dynSurf > bestR) {
          bestR = dynSurf;
          bestSurface = 'trampoline';
        }
      }
    }

    // Check solid cat playground tower platforms
    for (const tw of this.towerColliders) {
      const dot = dir.dot(tw.dir);
      if (dot < 0.996) continue;
      const arc = Math.acos(Math.min(1, dot)) * PLANET_RADIUS;
      const topR = tw.baseRadius + tw.height + tw.platformThickness * 0.5;
      if (arc < tw.platformRadius && actorRadialHeight >= topR - 0.75) {
        if (topR > bestR) {
          bestR = topR;
          bestSurface = 'wood';
        }
      }
    }

    // Check giant dual-slide tower switchback stair flights & flat top/landing decks
    if (this.slideTowerEntities.length > 0) {
      const localPt = this._v5;
      for (const st of this.slideTowerEntities) {
        if (dir.dot(st.dir) < 0.97) continue;
        localPt.copy(dir).multiplyScalar(actorRadialHeight).sub(st.basePos).applyQuaternion(st.invQuat);
        if (localPt.x < -7 || localPt.x > 7 || localPt.z < -23 || localPt.z > 6.5) continue;

        for (const p of st.model.platforms) {
          if (
            localPt.x >= p.minX - 0.22 &&
            localPt.x <= p.maxX + 0.22 &&
            localPt.z >= p.minZ - 0.22 &&
            localPt.z <= p.maxZ + 0.22 &&
            localPt.y >= p.y - 1.55
          ) {
            const deckR = Math.hypot(st.baseRadius + p.y, localPt.x, localPt.z);
            if (deckR > bestR) {
              bestR = deckR;
              bestSurface = 'wood';
              onSlideDeck = true;
            }
          }
        }

        for (const f of st.model.flights) {
          if (
            localPt.x >= f.minX - 0.22 &&
            localPt.x <= f.maxX + 0.22 &&
            localPt.z >= f.minZ - 0.35 &&
            localPt.z <= f.maxZ + 0.35
          ) {
            const t = THREE.MathUtils.clamp((localPt.z - f.zStart) / (f.zEnd - f.zStart), 0, 1);
            const flightY = f.yStart + (f.yEnd - f.yStart) * t;
            if (localPt.y >= flightY - 1.65) {
              const stepR = Math.hypot(st.baseRadius + flightY, localPt.x, localPt.z);
              if (stepR > bestR) {
                bestR = stepR;
                bestSurface = 'wood';
                onSlideDeck = true;
              }
            }
          }
        }
      }
    }

    // Check 4 physical houses: flat stone floor inside, smooth entrance ramp outside, pitched roof above ceiling
    if (this.houseEntities.size > 0) {
      const lPt = this._houseTmpA;
      const wPt = this._houseTmpB;
      const rise = HOUSE_ROOF_PEAK_Y - (HOUSE_CEIL_Y + 0.12);
      const halfSpan = HOUSE_HALF_D + 0.72;
      for (const h of this.houseEntities.values()) {
        if (dir.dot(h.dir) < 0.96) continue;
        lPt.copy(dir).multiplyScalar(actorRadialHeight).sub(h.basePos).applyQuaternion(h.invQuat);

        // Front stone threshold ramp (smooth entry flush from meadow into front doorway)
        if (
          Math.abs(lPt.x) <= 2.2 &&
          lPt.z >= HOUSE_HALF_D - 0.15 &&
          lPt.z <= HOUSE_HALF_D + 2.25 &&
          lPt.y <= HOUSE_FLOOR_Y + 1.1
        ) {
          const t = THREE.MathUtils.clamp((lPt.z - HOUSE_HALF_D) / 2.25, 0, 1);
          const rampY = THREE.MathUtils.lerp(HOUSE_FLOOR_Y, -0.22, t);
          wPt.set(lPt.x, rampY, lPt.z).applyQuaternion(h.quat).add(h.basePos);
          const rampR = wPt.length();
          if (rampR > bestR) {
            bestR = rampR;
            bestSurface = 'rock';
          }
        }

        // Inside house footprint: flat dark-gray slate floor ('tile' sound!) OR solid roof above ceiling
        if (Math.abs(lPt.x) <= HOUSE_HALF_W + 0.16 && Math.abs(lPt.z) <= HOUSE_HALF_D + 0.16) {
          if (lPt.y > HOUSE_CEIL_Y - 0.18) {
            const roofY = HOUSE_CEIL_Y + 0.22 + rise * Math.max(0, 1 - Math.abs(lPt.z) / halfSpan);
            wPt.set(lPt.x, roofY, lPt.z).applyQuaternion(h.quat).add(h.basePos);
            const roofR = wPt.length();
            if (roofR > bestR) {
              bestR = roofR;
              bestSurface = 'rock';
            }
          } else {
            wPt.set(lPt.x, HOUSE_FLOOR_Y, lPt.z).applyQuaternion(h.quat).add(h.basePos);
            const floorR = wPt.length();
            if (floorR > bestR) {
              bestR = floorR;
              bestSurface = 'tile';
            }
          }
        }
      }
    }
    } // end Planeta Gatuno-only colliders

    // Check solid open-top hover-ship walkable decks (parked OR flying anywhere, on both planets & in space!)
    if (this.shipEntities.size > 0) {
      const pCenter = this.activePlanet === 'ember' ? this.planet2Center : this._zeroVec;
      const rayPt = this._v5;
      const deckW = this._v3;
      const shipDir = this._v4;
      for (const sh of this.shipEntities.values()) {
        shipDir.copy(sh.pos).sub(pCenter);
        const shipDist = shipDir.length();
        if (shipDist < 1e-3 || Math.abs(shipDist - actorRadialHeight) > 8.0) continue;
        shipDir.multiplyScalar(1 / shipDist);
        if (dir.dot(shipDir) < 0.94) continue;
        // Project onto ship deck radius along dir
        const deckOriginR = shipDist + SHIP_DECK_Y;
        rayPt.copy(dir).multiplyScalar(Math.max(actorRadialHeight, deckOriginR)).add(pCenter);
        rayPt.sub(sh.pos).applyQuaternion(sh.invQuat);
        if (
          Math.abs(rayPt.x) <= SHIP_HULL_HALF_W - 0.14 &&
          Math.abs(rayPt.z) <= SHIP_HULL_HALF_L - 0.16 &&
          actorRadialHeight >= deckOriginR - 0.38
        ) {
          deckW.set(rayPt.x, SHIP_DECK_Y, rayPt.z).applyQuaternion(sh.quat).add(sh.pos);
          const deckR = deckW.distanceTo(pCenter);
          if (deckR > bestR && actorRadialHeight >= deckR - 0.34) {
            bestR = deckR;
            bestSurface = 'wood';
            onSlideDeck = false;
            shipId = sh.id;
          }
        }
      }
    }

    return { radius: bestR, surface: bestSurface, onSlideDeck, shipId };
  }

  private stepAutomatedTreeClimb(delta: number): void {
    if (!this.localRig || !this.climbState) return;
    const cs = this.climbState;
    const tr = this.treeColliders[cs.treeIdx];
    if (!tr) {
      this.climbState = null;
      return;
    }

    const baseR = tr.baseRadius;
    const barkOffset = tr.trunkRadius * 0.88 + this.localRig.collider.bodyRadius * 0.62;
    const topHeight = Math.max(2.2, tr.trunkHeight * 0.86);

    const anchorBase = this._v1
      .copy(tr.dir)
      .multiplyScalar(baseR)
      .addScaledVector(cs.approachDir, barkOffset);
    this.playerUp.copy(tr.dir);

    let pitchTarget = 0;
    let climbDir = 1;
    let isBiting = false;

    if (cs.phase === 'approach') {
      cs.timer += delta;
      this.playerPos.lerp(anchorBase, 1 - Math.exp(-9 * delta));
      this.playerForward.lerp(cs.trunkInwardDir, 1 - Math.exp(-12 * delta));
      this.reorthogonalizeTangent(this.playerForward, this.playerUp);
      if (this.playerPos.distanceTo(anchorBase) < 0.28 || cs.timer > 0.75) {
        cs.phase = 'climb_up';
        cs.progress = 0;
        cs.timer = 0;
      }
      this.buildOrientationFromUpForward(this._q1, this.playerUp, this.playerForward);
      this.localRig.root.position.copy(this.playerPos);
      this.localRig.root.quaternion.copy(this._q1);
      updateCatAnimation(this.localRig, {
        delta,
        elapsed: this.totalElapsed,
        horizontalSpeed: 5.5,
        verticalVel: 0,
        isGrounded: true,
        isRunning: false,
        isRagdoll: false,
        emote: null,
        emoteTimeLeft: 0,
        targetPitchSlope: 0,
        targetRollSlope: 0,
      });
      return;
    }

    if (cs.phase === 'climb_up') {
      cs.progress = Math.min(1, cs.progress + delta * 0.68);
      cs.climbPhase += delta * 13.5;
      const h = cs.progress * topHeight;
      this.playerPos.copy(anchorBase).addScaledVector(tr.dir, h);
      pitchTarget = -1.36; // Nose straight up gripping bark
      climbDir = 1;
      if (Math.random() < delta * 5.0) {
        this.audio.playFootstep('wood', false, 0.55);
      }
      if (cs.progress >= 1) {
        cs.phase = 'bite';
        cs.timer = 0;
      }
    } else if (cs.phase === 'bite') {
      cs.timer += delta;
      this.playerPos.copy(anchorBase).addScaledVector(tr.dir, topHeight);
      pitchTarget = -1.16;
      climbDir = 1;
      isBiting = true;
      if (!cs.pluckedSent && cs.timer > 0.24) {
        cs.pluckedSent = true;
        tr.fruitGroup.visible = false;
        if (!this.connected) {
          tr.fruitReadyAtMs = Date.now() + 180_000;
        }
        const item: HeldItemState = { itemType: 'fruit', fruitKind: tr.fruitKind };
        this.heldItem = item;
        setCatHeldItem(this.localRig, item);
        this.selfStats.strength = Number((this.selfStats.strength + 0.4).toFixed(2));
        this.statsDirty = true;
        this.audio.playJump(false);
        if (this.connected) {
          this.multiplayer.pluckFruit(tr.id, tr.fruitKind);
        }
        this.persistLocalRecord();
        this.onToast(`¡Quitaste ${FRUIT_NAMES[tr.fruitKind]}! Puedes comerlo o soltarlo.`);
        this.emitHudSnapshot(true);
      }
      if (cs.timer >= 0.62) {
        cs.phase = 'climb_down';
        cs.progress = 1;
        cs.timer = 0;
      }
    } else if (cs.phase === 'climb_down') {
      cs.progress = Math.max(0, cs.progress - delta * 0.78);
      cs.climbPhase -= delta * 12.0;
      const h = cs.progress * topHeight;
      this.playerPos.copy(anchorBase).addScaledVector(tr.dir, h);
      pitchTarget = -1.24;
      climbDir = -1;
      if (Math.random() < delta * 4.5) {
        this.audio.playFootstep('wood', false, 0.50);
      }
      if (cs.progress <= 0) {
        this.playerPos.copy(anchorBase);
        this.playerVel.set(0, 0, 0);
        this.isGrounded = true;
        this.climbState = null;
        this.prevRadialForClimb = this.playerPos.length();
        this.audio.playLanding('wood', 4.5);
        this.emitHudSnapshot(true);
        return;
      }
    }

    this.playerForward.copy(cs.trunkInwardDir);
    this.reorthogonalizeTangent(this.playerForward, this.playerUp);
    this.buildOrientationFromUpForward(this._q1, this.playerUp, this.playerForward);
    this.localRig.root.position.copy(this.playerPos);
    this.localRig.root.quaternion.copy(this._q1);
    this.playerVel.set(0, 0, 0);

    const groundR = getPlanetSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
    const alt = Math.max(0, this.playerPos.length() - groundR);
    const shMat = this.localRig.contactShadow.material as THREE.MeshBasicMaterial;
    shMat.opacity = Math.max(0.14, 0.70 - alt * 0.055);
    this.localRig.contactShadow.position.y = -alt + 0.05;

    updateCatAnimation(this.localRig, {
      delta,
      elapsed: this.totalElapsed,
      horizontalSpeed: 0,
      verticalVel: 0,
      isGrounded: true,
      isRunning: false,
      isRagdoll: false,
      isClimbingTree: true,
      climbPhase: cs.climbPhase,
      climbDir,
      isBiting,
      emote: null,
      emoteTimeLeft: 0,
      targetPitchSlope: pitchTarget,
      targetRollSlope: 0,
    });
  }

  private stepTrampolines(delta: number): void {
    const dt = Math.min(0.05, delta);
    for (const tr of this.trampolineColliders) {
      if (
        tr.deflection !== 0 ||
        tr.deflectionVel !== 0 ||
        tr.rimShake !== 0 ||
        tr.rimShakeVel !== 0
      ) {
        const matAcc = -210 * tr.deflection - 13 * tr.deflectionVel;
        tr.deflectionVel += matAcc * dt;
        tr.deflection = THREE.MathUtils.clamp(tr.deflection + tr.deflectionVel * dt, -0.18, 0.42);
        if (Math.abs(tr.deflection) < 0.0008 && Math.abs(tr.deflectionVel) < 0.004) {
          tr.deflection = 0;
          tr.deflectionVel = 0;
        }
        tr.matMesh.position.y = tr.heightOffset - 0.02 - tr.deflection;
        tr.matMesh.scale.y = Math.max(0.6, 1 + Math.abs(tr.deflection) * 0.65);

        const rimAcc = -280 * tr.rimShake - 18 * tr.rimShakeVel;
        tr.rimShakeVel += rimAcc * dt;
        tr.rimShake = THREE.MathUtils.clamp(tr.rimShake + tr.rimShakeVel * dt, -0.06, 0.14);
        if (Math.abs(tr.rimShake) < 0.0006 && Math.abs(tr.rimShakeVel) < 0.003) {
          tr.rimShake = 0;
          tr.rimShakeVel = 0;
        }
        tr.ringMesh.position.y = tr.heightOffset - tr.rimShake;
      }
    }
  }

  private stepLocalPhysics(delta: number): void {
    if (!this.localRig) return;
    this._housePrevWorldPos.copy(this.playerPos);

    if (this.biteAnimTimer > 0) {
      this.biteAnimTimer = Math.max(0, this.biteAnimTimer - delta);
    }
    if (this.ragdollRecoverTimer > 0) {
      this.ragdollRecoverTimer = Math.max(0, this.ragdollRecoverTimer - delta);
      if (this.ragdollRecoverTimer === 0 && this.isRagdoll && this.faintTimeLeft <= 0) {
        this.isRagdoll = false;
      }
    }
    if (this.faintTimeLeft > 0) {
      this.faintTimeLeft = Math.max(0, this.faintTimeLeft - delta);
      const curHp = typeof this.selfStats.hp === 'number' ? this.selfStats.hp : 0;
      this.selfStats.hp = Math.min(48, curHp + delta * 6.0);
      this.statsDirty = true;
      if (this.faintTimeLeft === 0) {
        this.selfStats.hp = Math.max(48, this.selfStats.hp);
        this.onToast('Te despertaste y sigues recuperando fuerzas.');
        this.emitHudSnapshot(true);
      }
    } else if (typeof this.selfStats.hp === 'number' && this.selfStats.hp < 100) {
      const hpRegen = this.currentEmote === 'sleep' ? 7.2 : 3.8;
      this.selfStats.hp = Math.min(100, this.selfStats.hp + hpRegen * delta);
      this.statsDirty = true;
    }

    if (this.climbState) {
      this.interactPrompt = null;
      this.nearbySeesaw = null;
      this.nearbySwing = null;
      this.nearbySlide = null;
      this.stepAutomatedTreeClimb(delta);
      return;
    }

    // Active Seesaw ride: lock cat smoothly onto its assigned tilting seat
    if (this.activeSeesawRide) {
      const ent = this.seesawEntities.get(this.activeSeesawRide.id);
      if (ent) {
        this.interactPrompt = null;
        this.nearbySeesaw = null;
        this.nearbySwing = null;
        this.nearbySlide = null;
        const anchor =
          this.activeSeesawRide.side === 'A'
            ? ent.model.seatAnchorsA[this.activeSeesawRide.seatIdx]
            : ent.model.seatAnchorsB[this.activeSeesawRide.seatIdx];
        if (anchor) {
          anchor.getWorldPosition(this.playerPos);
          anchor.getWorldQuaternion(this._q1);
          this.playerUp.copy(this.playerPos).normalize();
          this.playerForward.set(0, 0, 1).applyQuaternion(this._q1);
          this.reorthogonalizeTangent(this.playerForward, this.playerUp);
          this.playerVel.set(0, 0, 0);
          this.isGrounded = true;
          this.currentSurface = 'wood';
          this.localRig.root.position.copy(this.playerPos);
          this.localRig.root.quaternion.copy(this._q1);
          const gR = getPlanetSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
          const alt = Math.max(0, this.playerPos.length() - gR);
          const shMat = this.localRig.contactShadow.material as THREE.MeshBasicMaterial;
          shMat.opacity = Math.max(0.16, 0.70 - alt * 0.06);
          this.localRig.contactShadow.position.y = -alt + 0.05;
          updateCatAnimation(this.localRig, {
            delta,
            elapsed: this.totalElapsed,
            horizontalSpeed: 0,
            verticalVel: 0,
            isGrounded: true,
            isRunning: false,
            isRagdoll: false,
            isSitting: true,
            emote: this.currentEmote,
            emoteTimeLeft: this.emoteTimeLeft,
            targetPitchSlope: 0,
            targetRollSlope: 0,
          });
          this.wasGroundedPrev = true;
          return;
        }
      }
      this.activeSeesawRide = null;
    }

    // Active Swing ride: lock cat onto its swinging pendulum seat
    if (this.activeSwingRide) {
      const ent = this.swingEntities.get(this.activeSwingRide.id);
      if (ent) {
        this.interactPrompt = null;
        this.nearbySeesaw = null;
        this.nearbySwing = null;
        this.nearbySlide = null;
        const gIdx = this.activeSwingRide.level * 3 + this.activeSwingRide.seatIdx;
        const anchor = ent.model.seatAnchors[gIdx];
        if (anchor) {
          anchor.getWorldPosition(this.playerPos);
          anchor.getWorldQuaternion(this._q1);
          this.playerUp.copy(this.playerPos).normalize();
          this.playerForward.set(0, 0, 1).applyQuaternion(this._q1);
          this.reorthogonalizeTangent(this.playerForward, this.playerUp);
          this.playerVel.set(0, 0, 0);
          this.isGrounded = false;
          this.currentSurface = 'wood';
          this.localRig.root.position.copy(this.playerPos);
          this.localRig.root.quaternion.copy(this._q1);
          const gR = getPlanetSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
          const alt = Math.max(0, this.playerPos.length() - gR);
          const shMat = this.localRig.contactShadow.material as THREE.MeshBasicMaterial;
          shMat.opacity = Math.max(0.12, 0.64 - alt * 0.025);
          this.localRig.contactShadow.position.y = -alt + 0.05;
          updateCatAnimation(this.localRig, {
            delta,
            elapsed: this.totalElapsed,
            horizontalSpeed: 0,
            verticalVel: 0,
            isGrounded: true,
            isRunning: false,
            isRagdoll: false,
            isSitting: true,
            swingAngle: ent.displayAngles[gIdx],
            swingVel: ent.displayAngVels[gIdx],
            isPumpingSwing: Boolean(this.swingPumpHeld || this.keys.has('KeyW') || this.keys.has('ArrowUp')),
            emote: this.currentEmote,
            emoteTimeLeft: this.emoteTimeLeft,
            targetPitchSlope: 0,
            targetRollSlope: 0,
          });
          this.wasGroundedPrev = false;
          return;
        }
      }
      this.activeSwingRide = null;
    }

    // Active Ship ride: lock cat smoothly onto its exact assigned open-top seat!
    if (this.activeShipRide) {
      const ent = this.shipEntities.get(this.activeShipRide.id);
      if (ent) {
        this.interactPrompt = null;
        this.nearbySeesaw = null;
        this.nearbySwing = null;
        this.nearbySlide = null;
        this.nearbyShip = null;
        this.standingOnShipId = null;
        const anchor = ent.model.seatAnchors[this.activeShipRide.seatIdx];
        if (anchor) {
          anchor.getWorldPosition(this.playerPos);
          anchor.getWorldQuaternion(this._q1);
          if (ent.isInSpace) {
            // In deep space: keep horizon completely locked to the ship's free-space up
            if (!this.shipWasInSpace) {
              this.spaceRefUp.set(0, 1, 0).applyQuaternion(ent.quat).normalize();
              this.shipWasInSpace = true;
            }
            this.playerUp.copy(this.spaceRefUp);
          } else {
            this.shipWasInSpace = false;
            const shPlanet = this.detectActivePlanet(ent.pos, this.activePlanet);
            const shCenter = shPlanet === 'ember' ? this.planet2Center : this._zeroVec;
            const targetUp = this._shipTmpA.copy(ent.pos).sub(shCenter).normalize();
            this.playerUp.lerp(targetUp, 1 - Math.exp(-8.5 * delta)).normalize();
          }
          this.playerForward.set(0, 0, 1).applyQuaternion(this._q1);
          this.reorthogonalizeTangent(this.playerForward, this.playerUp);
          this.playerVel.copy(ent.vel);
          this.isGrounded = true;
          this.currentSurface = 'wood';
          this.localRig.root.position.copy(this.playerPos);
          this.localRig.root.quaternion.copy(this._q1);
          // Hide cat ground contact shadow while seated inside the ship hull
          const shMat = this.localRig.contactShadow.material as THREE.MeshBasicMaterial;
          shMat.opacity = 0.22;
          this.localRig.contactShadow.position.y = -0.34;
          updateCatAnimation(this.localRig, {
            delta,
            elapsed: this.totalElapsed,
            horizontalSpeed: 0,
            verticalVel: 0,
            isGrounded: true,
            isRunning: false,
            isRagdoll: false,
            isSitting: true,
            emote: this.currentEmote,
            emoteTimeLeft: this.emoteTimeLeft,
            targetPitchSlope: 0,
            targetRollSlope: 0,
          });
          this.wasGroundedPrev = true;
          return;
        }
      }
      this.activeShipRide = null;
      this.shipThrustUp = false;
      this.shipThrustDown = false;
    }

    // Active Unicorn ride: steer smoothly across Solis's curved terrain with rider locked to saddleAnchor!
    if (this.activeUnicornRideId) {
      const ent = this.unicornEntities.get(this.activeUnicornRideId);
      if (ent) {
        this.interactPrompt = null;
        this.nearbySeesaw = null;
        this.nearbySwing = null;
        this.nearbySlide = null;
        this.nearbyShip = null;
        this.standingOnShipId = null;

        const up = ent.currentDir;
        // Build camera-relative tangent frame on Solis matching server dirToHeadingYaw
        const ref = Math.abs(up.y) < 0.9 ? this._worldUpConst : this._v3.set(1, 0, 0);
        const east = this._v1.crossVectors(ref, up).normalize();
        const north = this._v2.crossVectors(up, east).normalize();

        const camFwd = this._shipTmpA.copy(this.camForwardBasis);
        this.reorthogonalizeTangent(camFwd, up);
        const camRight = this._shipTmpB.crossVectors(camFwd, up).normalize();

        let inFwd = 0;
        let inRight = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inFwd += 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inFwd -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inRight += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inRight -= 1;

        const moveVec = this._shipTmpC
          .set(0, 0, 0)
          .addScaledVector(camFwd, inFwd)
          .addScaledVector(camRight, inRight);
        const hasInput = moveVec.lengthSq() > 0.01;
        const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.isRunning;
        const maxSpd = shiftHeld ? 12.2 : 6.1;
        const targetSpd = hasInput ? maxSpd : 0;
        const accelLambda = hasInput ? 5.2 : 7.5;
        this.unicornRideSpeed += (targetSpd - this.unicornRideSpeed) * (1 - Math.exp(-accelLambda * delta));
        if (this.unicornRideSpeed < 0.06 && !hasInput) this.unicornRideSpeed = 0;

        if (hasInput) {
          moveVec.normalize();
          const targetYaw = Math.atan2(moveVec.dot(east), moveVec.dot(north));
          let yawDiff = targetYaw - ent.currentYaw;
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          ent.currentYaw += yawDiff * (1 - Math.exp(-7.2 * delta));
        }

        if (this.unicornRideSpeed > 0.06) {
          const sinY = Math.sin(ent.currentYaw);
          const cosY = Math.cos(ent.currentYaw);
          const fwd = this._v4.copy(east).multiplyScalar(sinY).addScaledVector(north, cosY).normalize();
          const arcAng = (this.unicornRideSpeed * delta) / PLANET2_RADIUS;
          ent.currentDir.addScaledVector(fwd, arcAng).normalize();
        }

        // Gentle local separation so ridden unicorn never clips through other unicorns
        const serverNow = Date.now() + this.serverTimeOffsetMs;
        const selfGrowth = getUnicornGrowthProgress(ent.state.bornAt, ent.state.isFounder, serverNow);
        const selfScale = ent.state.dna.morphology.heightScale * getUnicornVisualScale(selfGrowth);
        for (const other of this.unicornEntities.values()) {
          if (other.id === ent.id) continue;
          const oGrowth = getUnicornGrowthProgress(other.state.bornAt, other.state.isFounder, serverNow);
          const oScale = other.state.dna.morphology.heightScale * getUnicornVisualScale(oGrowth);
          const minSep = 2.4 * ((selfScale + oScale) * 0.5);
          const diff = this._houseTmpA.copy(ent.currentDir).sub(other.currentDir);
          const distM = diff.length() * PLANET2_RADIUS;
          if (distM < minSep && distM > 1e-4) {
            diff.normalize();
            const pushArc = (minSep - distM) / PLANET2_RADIUS;
            ent.currentDir.addScaledVector(diff, pushArc).normalize();
          }
        }

        ent.targetDir.copy(ent.currentDir);
        ent.targetYaw = ent.currentYaw;
        ent.currentSpeed = this.unicornRideSpeed;
        const rideBehavior: 'idle' | 'walk' | 'trot' =
          this.unicornRideSpeed > 7.6 ? 'trot' : this.unicornRideSpeed > 0.35 ? 'walk' : 'idle';
        ent.state.behavior = rideBehavior;
        ent.state.speed = this.unicornRideSpeed;

        this.positionUnicornOnSolis(ent, delta);
        ent.rig.root.updateMatrixWorld(true);
        ent.rig.saddleAnchor.getWorldPosition(this.playerPos);
        ent.rig.saddleAnchor.getWorldQuaternion(this._q1);

        this.playerUp.copy(ent.currentDir);
        this.playerForward.set(0, 0, 1).applyQuaternion(this._q1);
        this.reorthogonalizeTangent(this.playerForward, this.playerUp);
        this.playerVel.copy(this.playerForward).multiplyScalar(this.unicornRideSpeed);
        this.isGrounded = true;
        this.currentSurface = 'grass';
        this.localRig.root.position.copy(this.playerPos);
        this.localRig.root.quaternion.copy(this._q1);

        const shMat = this.localRig.contactShadow.material as THREE.MeshBasicMaterial;
        shMat.opacity = 0.16;
        this.localRig.contactShadow.position.y = -0.02;

        updateCatAnimation(this.localRig, {
          delta,
          elapsed: this.totalElapsed,
          horizontalSpeed: 0,
          verticalVel: 0,
          isGrounded: true,
          isRunning: false,
          isRagdoll: false,
          isSitting: true,
          emote: this.currentEmote,
          emoteTimeLeft: this.emoteTimeLeft,
          targetPitchSlope: 0,
          targetRollSlope: 0,
        });

        const nowMs = performance.now();
        if (this.connected && nowMs - this.lastUnicornRideSendMs >= 50) {
          this.lastUnicornRideSendMs = nowMs;
          const surfR = getPlanet2SurfaceRadius(ent.currentDir.x, ent.currentDir.y, ent.currentDir.z);
          this.multiplayer.sendUnicornRideInput({
            unicornId: ent.id,
            pos: {
              x: ent.currentDir.x * surfR,
              y: ent.currentDir.y * surfR,
              z: ent.currentDir.z * surfR,
            },
            dir: { x: ent.currentDir.x, y: ent.currentDir.y, z: ent.currentDir.z },
            yaw: ent.currentYaw,
            speed: this.unicornRideSpeed,
            behavior: rideBehavior,
          });
        }
        this.wasGroundedPrev = true;
        return;
      }
      this.activeUnicornRideId = null;
      this.unicornRideSpeed = 0;
    }

    // Active Slide ride: balanced, brisk gravity acceleration identical on both curved & straight slides!
    if (this.activeSlideRide) {
      this.interactPrompt = null;
      this.nearbySeesaw = null;
      this.nearbySwing = null;
      this.nearbySlide = null;
      this.nearbyShip = null;
      this.stepActiveSlide(delta);
      return;
    }

    const collider = this.localRig.collider;
    const bodyColR = collider.bodyRadius * this.localRig.animState.growthScale;
    const blockedMovement = this.isRagdoll || this.faintTimeLeft > 0;

    // 1. Update active planet gravity center & local up normal via parallel transport
    this.syncActivePlanet(true);
    const activeCenter = this.activePlanet === 'ember' ? this.planet2Center : this._zeroVec;
    const prevUp = this._v4.copy(this.playerUp);
    this.playerUp.copy(this.playerPos).sub(activeCenter).normalize();
    this._q1.setFromUnitVectors(prevUp, this.playerUp);
    this.playerForward.applyQuaternion(this._q1);
    this.camForwardBasis.applyQuaternion(this._q1);
    this.reorthogonalizeTangent(this.playerForward, this.playerUp);
    this.reorthogonalizeTangent(this.camForwardBasis, this.playerUp);

    // 2. Read WASD / Arrows / Mobile Joystick input relative to camera spherical frame
    let inX = 0;
    let inZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inZ -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;

    if (Math.abs(this.joystickX) > 0.05 || Math.abs(this.joystickY) > 0.05) {
      inX = this.joystickX;
      inZ = -this.joystickY;
    }

    const inputLen = Math.hypot(inX, inZ);
    const camRight = this._right.crossVectors(this.camForwardBasis, this.playerUp).normalize();
    this._moveDir.set(0, 0, 0);
    if (inputLen > 0.01 && !blockedMovement) {
      this._moveDir
        .addScaledVector(this.camForwardBasis, inZ)
        .addScaledVector(camRight, inX)
        .normalize();
      if (this.currentEmote === 'sleep' || this.currentEmote === 'dance') {
        this.currentEmote = null;
        this.emoteTimeLeft = 0;
      }
    }

    // Decompose velocity into radial (up/down) & tangential (horizontal across sphere)
    let radialVel = this.playerVel.dot(this.playerUp);
    const tangentVel = this._v1.copy(this.playerVel).addScaledVector(this.playerUp, -radialVel);

    // Strength NEVER decreases! Temporary energy drain applies only while sprinting continuously
    // and recovers faster when stopping; adaptation heavily reduces sprint energy cost.
    const strBonus = Math.min(0.28, Math.max(0, this.selfStats.strength - 10) * 0.008);
    const terrainNormTup = this.getActiveTerrainNormal(this.playerUp.x, this.playerUp.y, this.playerUp.z);
    this._v3.set(terrainNormTup.x, terrainNormTup.y, terrainNormTup.z);
    const slopeDot = this._v3.dot(this.playerUp);

    if (this.selfStats.energy <= 0.5) {
      this.exhaustedFromRun = true;
    } else if (this.selfStats.energy >= 12) {
      this.exhaustedFromRun = false;
    }
    const wantsRun = this.isRunning && !this.exhaustedFromRun && this.selfStats.energy > 0.5;
    // On Solis dark-earth areas: running is faster & floatier, walking is slightly slower.
    // On dry yellowed grass patches: normal ground movement (almost no dust/float!).
    // Adaptation on Solis starts at 0% for everyone: at >= 1/3 (33.3%) adapted, running
    // gains a subtle minimum speed boost (+4%) scaling smoothly up to +14% at 100%!
    const isOnSolis = this.activePlanet === 'ember';
    const solisAdaptRaw = Math.min(100, Math.max(0, this.selfStats.solisAdaptation ?? 0));
    const solisAdapt = solisAdaptRaw / 100;
    const solisSpeedBonus =
      solisAdaptRaw >= 33.3
        ? 0.04 + ((solisAdaptRaw - 33.3) / 66.7) * 0.10
        : 0;
    const solisDryGrass = isOnSolis ? getPlanet2DryGrassFactor(this.playerUp.x, this.playerUp.y, this.playerUp.z) : 1.0;
    const solisDustBoost = isOnSolis ? Math.max(0, 1.0 - THREE.MathUtils.smoothstep(solisDryGrass, 0.38, 0.62)) : 0;
    const baseMax = wantsRun
      ? 14.0 * (1.0 + solisDustBoost * 0.38) * (1.0 + solisSpeedBonus)
      : 7.4 * (1.0 - solisDustBoost * 0.16);
    const maxSpeed = baseMax * (0.88 + 0.12 * this.localRig.dna.proportions.scale) * (1 + strBonus * 0.55);
    const targetSpeed = inputLen > 0.01 && !blockedMovement ? maxSpeed * Math.min(1, inputLen) : 0;
    const targetTanVel = this._v2.copy(this._moveDir).multiplyScalar(targetSpeed);
    const accelLambda = this.isGrounded ? (targetSpeed > 0 ? 15.0 : 14.5) : 5.2;
    tangentVel.x = THREE.MathUtils.damp(tangentVel.x, targetTanVel.x, accelLambda, delta);
    tangentVel.y = THREE.MathUtils.damp(tangentVel.y, targetTanVel.y, accelLambda, delta);
    tangentVel.z = THREE.MathUtils.damp(tangentVel.z, targetTanVel.z, accelLambda, delta);

    // Slight realistic sliding only when ragdolling on steep rock faces
    if (this.isGrounded && !this.isOnSlideDeck && this.isRagdoll && slopeDot < 0.85) {
      const slopeTangent = this._v3.addScaledVector(this.playerUp, -slopeDot);
      tangentVel.addScaledVector(slopeTangent, 18 * delta);
    }

    // Rotate cat crisply toward movement heading
    if (this._moveDir.lengthSq() > 0.05 && !this.isRagdoll) {
      const blend = 1 - Math.exp(-16 * delta);
      this.playerForward.lerp(this._moveDir, blend);
      this.reorthogonalizeTangent(this.playerForward, this.playerUp);
    }
    if (this.currentEmote === 'spin' && this.emoteTimeLeft > 0) {
      this._q2.setFromAxisAngle(this.playerUp, delta * 11);
      this.playerForward.applyQuaternion(this._q2);
      this.reorthogonalizeTangent(this.playerForward, this.playerUp);
    }

    // 3. Apply spherical gravity (Planeta Gatuno or Solis) + lighter floaty run gravity on Solis dark earth
    const localGrav = isOnSolis
      ? PLANET2_GRAVITY_ACCEL * (wantsRun ? 1.0 - solisDustBoost * 0.28 : 1.0)
      : GRAVITY_ACCEL;
    radialVel -= localGrav * delta;
    this.playerVel.copy(tangentVel).addScaledVector(this.playerUp, radialVel);

    // Physical Moon own gravity field (gentle lunar pull only when close to the Moon)
    const moonDiff = this._v2.copy(this.lastTelemetry.moonPos).sub(this.playerPos);
    const moonDist = moonDiff.length();
    if (moonDist < MOON_GRAVITY_RANGE && moonDist > 0.1) {
      const falloff = Math.pow(Math.max(0, 1 - moonDist / MOON_GRAVITY_RANGE), 1.4);
      this.playerVel.addScaledVector(moonDiff.multiplyScalar(1 / moonDist), MOON_GRAVITY_ACCEL * falloff * delta);
    }

    this._prevPlayerPos.copy(this.playerPos);
    this.playerPos.addScaledVector(this.playerVel, delta);

    // Solid physical surface collision against the Moon & Sun bodies
    const toPlayerMoon = this._v2.copy(this.playerPos).sub(this.lastTelemetry.moonPos);
    const dMoon = toPlayerMoon.length();
    const minMoonR = MOON_RADIUS + bodyColR;
    if (dMoon < minMoonR && dMoon > 1e-4) {
      toPlayerMoon.multiplyScalar(1 / dMoon);
      this.playerPos.copy(this.lastTelemetry.moonPos).addScaledVector(toPlayerMoon, minMoonR);
      const vn = this.playerVel.dot(toPlayerMoon);
      if (vn < 0) this.playerVel.addScaledVector(toPlayerMoon, -vn);
    }
    const toPlayerSun = this._v2.copy(this.playerPos).sub(this.lastTelemetry.sunPos);
    const dSun = toPlayerSun.length();
    const minSunR = SUN_RADIUS + bodyColR;
    if (dSun < minSunR && dSun > 1e-4) {
      toPlayerSun.multiplyScalar(1 / dSun);
      this.playerPos.copy(this.lastTelemetry.sunPos).addScaledVector(toPlayerSun, minSunR);
      const vn = this.playerVel.dot(toPlayerSun);
      if (vn < 0) this.playerVel.addScaledVector(toPlayerSun, -vn);
    }

    // Recompute radial unit direction & distance relative to active planet center
    // (Use planet2Center / _zeroVec directly — NEVER _v5, because sampleGroundAt overwrites _v5!)
    this.syncActivePlanet(true);
    const pCenterAfter = this.activePlanet === 'ember' ? this.planet2Center : this._zeroVec;
    this.playerUp.copy(this.playerPos).sub(pCenterAfter).normalize();
    const curRadius = this.playerPos.distanceTo(pCenterAfter);

    // 4. Physical trampoline entry, stabilization & endless auto-bounce (Planeta Gatuno only)
    const hasMoveInput = inputLen > 0.05 && !blockedMovement;
    if (blockedMovement || this.activePlanet !== 'main') {
      this.activeTrampolineIdx = null;
    }

    // Detect entering a trampoline perimeter and smoothly stepping up onto its top mat
    if (this.activePlanet === 'main' && this.activeTrampolineIdx === null && !blockedMovement) {
      for (let i = 0; i < this.trampolineColliders.length; i++) {
        const tr = this.trampolineColliders[i];
        const dot = this.playerUp.dot(tr.dir);
        if (dot < 0.995) continue;
        const arc = Math.acos(Math.min(1, dot)) * PLANET_RADIUS;
        if (arc <= tr.radius + bodyColR * 0.25 && curRadius >= tr.baseRadius - 0.5 && curRadius <= tr.surfaceRadius + 0.65) {
          const toCenter = this._v2.copy(tr.dir).addScaledVector(this.playerUp, -dot);
          const movingInto = !hasMoveInput || arc < tr.radius * 0.96 || (toCenter.lengthSq() > 1e-6 && this._moveDir.dot(toCenter) > -0.15);
          if (movingInto) {
            this.activeTrampolineIdx = i;
            const dynSurf = tr.surfaceRadius - tr.deflection * 0.7;
            if (curRadius < dynSurf) {
              this.playerPos.copy(this.playerUp).multiplyScalar(dynSurf);
            }
            tr.deflection = Math.min(0.38, tr.deflection + 0.26);
            tr.deflectionVel = 1.75;
            tr.rimShake = 0.06;
            tr.rimShakeVel = 0.42;
            radialVel = 15.8;
            this.isGrounded = false;
            this.currentSurface = 'trampoline';
            this.lastContactWasTrampoline = true;
            this.localRig.animState.landSquash = 0.62;
            this.audio.playJump(true);
            this.playerVel.copy(tangentVel).addScaledVector(this.playerUp, radialVel);
            break;
          }
        }
      }
    }

    // Stabilize cat right above its active trampoline so it bounces non-stop until moved away
    if (this.activePlanet === 'main' && this.activeTrampolineIdx !== null) {
      const tr = this.trampolineColliders[this.activeTrampolineIdx];
      const dot = this.playerUp.dot(tr.dir);
      const arc = Math.acos(Math.min(1, Math.max(-1, dot))) * PLANET_RADIUS;
      if (arc > tr.radius + bodyColR * 0.45 && hasMoveInput) {
        this.activeTrampolineIdx = null;
      } else if (!hasMoveInput) {
        // Gently damp horizontal drift and pull slightly back over the mat center
        tangentVel.multiplyScalar(Math.exp(-8.5 * delta));
        if (arc > 0.14) {
          const inward = this._v2.copy(tr.dir).addScaledVector(this.playerUp, -dot);
          if (inward.lengthSq() > 1e-6) {
            inward.normalize();
            const pullSpeed = Math.min(5.2, arc * 2.8);
            tangentVel.addScaledVector(inward, pullSpeed * Math.min(1, delta * 9.0));
            this.playerPos.addScaledVector(inward, Math.min(arc, arc * Math.min(1, delta * 4.5)));
            this.playerUp.copy(this.playerPos).normalize();
          }
        }
        this.playerVel.copy(tangentVel).addScaledVector(this.playerUp, radialVel);
      } else if (arc > tr.radius * 1.15) {
        // Player steered clear of trampoline while airborne
        this.activeTrampolineIdx = null;
      }
    }

    // 5. Ground, trampoline mat & elevated platform collision
    const curRadiusPost = this.playerPos.distanceTo(pCenterAfter);
    const sample = this.sampleGroundAt(this.playerUp, curRadiusPost);
    this.currentSurface = sample.surface;
    this.isOnSlideDeck = Boolean(sample.onSlideDeck);
    this.standingOnShipId = typeof sample.shipId === 'number' ? sample.shipId : null;

    if (curRadiusPost <= sample.radius) {
      this.playerPos.copy(pCenterAfter).addScaledVector(this.playerUp, sample.radius);

      // Landing squash & surface-specific impact audio!
      if (!this.wasGroundedPrev && radialVel < -3.5) {
        this.localRig.animState.landSquash = Math.min(1.0, Math.abs(radialVel) / 14);
        this.audio.playLanding(sample.surface, Math.abs(radialVel));
      }

      if (this.activePlanet === 'main' && sample.surface === 'trampoline' && !blockedMovement) {
        // Find matching trampoline for elastic spring compression
        let hitIdx = this.activeTrampolineIdx;
        if (hitIdx === null) {
          for (let i = 0; i < this.trampolineColliders.length; i++) {
            const tr = this.trampolineColliders[i];
            const dot = this.playerUp.dot(tr.dir);
            if (dot < 0.996) continue;
            const arc = Math.acos(Math.min(1, dot)) * PLANET_RADIUS;
            if (arc < tr.radius * 1.05) {
              hitIdx = i;
              break;
            }
          }
        }
        if (hitIdx !== null) {
          const tr = this.trampolineColliders[hitIdx];
          this.activeTrampolineIdx = hitIdx;
          tr.deflection = Math.min(0.40, tr.deflection + 0.28);
          tr.deflectionVel = 1.9;
          tr.rimShake = 0.065;
          tr.rimShakeVel = 0.45;
        }
        radialVel = 15.8;
        this.isGrounded = false;
        this.lastContactWasTrampoline = true;
        this.localRig.animState.landSquash = Math.max(this.localRig.animState.landSquash, 0.58);
        this.audio.playJump(true);
      } else {
        if (this.activePlanet === 'main' && sample.surface === 'trampoline') {
          // Ragdolled/fainted cat still compresses the mat softly when landing on top
          for (const tr of this.trampolineColliders) {
            if (this.playerUp.dot(tr.dir) >= 0.996 && Math.abs(radialVel) > 2.0) {
              tr.deflection = Math.min(0.24, tr.deflection + Math.abs(radialVel) * 0.02);
              tr.deflectionVel = Math.max(tr.deflectionVel, 0.8);
              break;
            }
          }
        } else {
          this.activeTrampolineIdx = null;
        }
        radialVel = 0;
        this.isGrounded = true;
        this.lastContactWasTrampoline = this.activePlanet === 'main' && sample.surface === 'trampoline';
      }
      this.playerVel.copy(tangentVel).addScaledVector(this.playerUp, radialVel);
    } else {
      this.isGrounded = false;
      this.lastContactWasTrampoline = false;
    }

    // 5. Mesh-derived collisions against Tree Trunks, Tower Pillars & Boulders (Planeta Gatuno only)
    if (this.activePlanet === 'main') {
    const curRNow = this.playerPos.length();
    // Trees
    for (const tr of this.treeColliders) {
      const dot = this.playerUp.dot(tr.dir);
      if (dot < 0.996) continue;
      if (curRNow > tr.baseRadius + tr.trunkHeight + 1.0) continue;
      const minSep = tr.trunkRadius * 0.92 + bodyColR;
      const treePt = this._v3.copy(tr.dir).multiplyScalar(curRNow);
      const diff = this._v2.copy(this.playerPos).sub(treePt);
      const dist = diff.length();
      if (dist < minSep && dist > 1e-4) {
        diff.multiplyScalar((minSep - dist) / dist);
        this.playerPos.add(diff);
        // Remove velocity component into trunk
        const nrm = diff.normalize();
        const vn = this.playerVel.dot(nrm);
        if (vn < 0) this.playerVel.addScaledVector(nrm, -vn);
      }
    }

    // Tower pillars
    for (const tw of this.towerColliders) {
      const dot = this.playerUp.dot(tw.dir);
      if (dot < 0.996) continue;
      if (curRNow > tw.baseRadius + tw.height - tw.platformThickness * 0.6) continue;
      const minSep = tw.pillarRadius + bodyColR;
      const pillarPt = this._v3.copy(tw.dir).multiplyScalar(curRNow);
      const diff = this._v2.copy(this.playerPos).sub(pillarPt);
      const dist = diff.length();
      if (dist < minSep && dist > 1e-4) {
        diff.multiplyScalar((minSep - dist) / dist);
        this.playerPos.add(diff);
        const nrm = diff.normalize();
        const vn = this.playerVel.dot(nrm);
        if (vn < 0) this.playerVel.addScaledVector(nrm, -vn);
      }
    }

    // Boulders
    for (const rk of this.rockColliders) {
      const diff = this._v2.copy(this.playerPos).sub(rk.worldCenter);
      const minSep = rk.radius + bodyColR;
      const distSq = diff.lengthSq();
      if (distSq < minSep * minSep && distSq > 1e-4) {
        const dist = Math.sqrt(distSq);
        const nrm = diff.multiplyScalar(1 / dist);
        const upDot = nrm.dot(this.playerUp);
        if (upDot > 0.62) {
          // Cats can gracefully climb/stand on top of gentle boulders!
          this.playerPos.copy(rk.worldCenter).addScaledVector(nrm, minSep);
          this.isGrounded = true;
          const vn = this.playerVel.dot(nrm);
          if (vn < 0) this.playerVel.addScaledVector(nrm, -vn);
        } else {
          this.playerPos.addScaledVector(nrm, minSep - dist);
          const vn = this.playerVel.dot(nrm);
          if (vn < 0) this.playerVel.addScaledVector(nrm, -vn);
        }
      }
    }
    } // end Planeta Gatuno terrain props collision

    // Soft elastic cat-to-cat body collision using BOTH cats' real mesh radii!
    for (const rp of this.remotePlayers.values()) {
      const diff = this._v2.copy(this.playerPos).sub(rp.currentPos);
      const minSep = bodyColR + rp.rig.collider.bodyRadius;
      const distSq = diff.lengthSq();
      if (distSq < minSep * minSep && distSq > 1e-4) {
        const dist = Math.sqrt(distSq);
        const push = (minSep - dist) * 0.48;
        diff.multiplyScalar(1 / dist);
        this.playerPos.addScaledVector(diff, push);
      }
    }

    // Solid physical collision against ALL slide tower railings & stair handrails (swept anti-tunneling, impassable!)
    if (this.slideTowerEntities.length > 0 && !this.activeSlideRide) {
      const railRadius = Math.max(0.32, bodyColR * 0.90) + 0.16;
      const localPt = this._v5;
      const localVel = this._v4;
      const prevLocal = this._prevLocalPt;
      for (const st of this.slideTowerEntities) {
        if (this.playerUp.dot(st.dir) < 0.96) continue;
        localPt.copy(this.playerPos).sub(st.basePos).applyQuaternion(st.invQuat);
        prevLocal.copy(this._prevPlayerPos).sub(st.basePos).applyQuaternion(st.invQuat);
        const curInBox =
          localPt.x >= -7.5 && localPt.x <= 7.5 &&
          localPt.z >= -23.0 && localPt.z <= 7.5 &&
          localPt.y <= st.platformHeight + 6.0;
        const prevInBox =
          prevLocal.x >= -7.5 && prevLocal.x <= 7.5 &&
          prevLocal.z >= -23.0 && prevLocal.z <= 7.5 &&
          prevLocal.y <= st.platformHeight + 6.0;
        if (!curInBox && !prevInBox) continue;

        localVel.copy(this.playerVel).applyQuaternion(st.invQuat);
        let pushedAny = false;

        // 1. Continuous swept 2D segment-crossing check prevents sprinting/tunneling through thin railings
        const stepDx = localPt.x - prevLocal.x;
        const stepDz = localPt.z - prevLocal.z;
        const stepLenSq = stepDx * stepDx + stepDz * stepDz;
        const canSweep = stepLenSq > 1e-10 && stepLenSq < 144.0;
        if (canSweep) {
          for (let sweepPass = 0; sweepPass < 3; sweepPass++) {
            const d1x = localPt.x - prevLocal.x;
            const d1z = localPt.z - prevLocal.z;
            if (d1x * d1x + d1z * d1z < 1e-10) break;

            let bestU = Infinity;
            let bestNx = 0;
            let bestNz = 0;
            let hitSeg: (typeof st.model.railings)[number] | null = null;

            for (const seg of st.model.railings) {
              const abx = seg.x2 - seg.x1;
              const abz = seg.z2 - seg.z1;
              const cross = d1x * abz - d1z * abx;
              if (Math.abs(cross) < 1e-8) continue;

              const rpx = seg.x1 - prevLocal.x;
              const rpz = seg.z1 - prevLocal.z;
              const u = (rpx * abz - rpz * abx) / cross;
              if (u < 0 || u > 1 || u >= bestU) continue;
              const t = (rpx * d1z - rpz * d1x) / cross;
              if (t < 0 || t > 1) continue;

              const yAtHit = prevLocal.y + (localPt.y - prevLocal.y) * u;
              const yMin = seg.y1Min + (seg.y2Min - seg.y1Min) * t;
              const yMax = seg.y1Max + (seg.y2Max - seg.y1Max) * t;
              if (yAtHit + 0.85 < yMin || yAtHit > yMax) continue;

              const segLen = Math.hypot(abx, abz);
              if (segLen < 1e-6) continue;
              let nx = -abz / segLen;
              let nz = abx / segLen;
              const sidePrev = (prevLocal.x - seg.x1) * nx + (prevLocal.z - seg.z1) * nz;
              if (sidePrev < -1e-5 || (Math.abs(sidePrev) <= 1e-5 && d1x * nx + d1z * nz > 0)) {
                nx = -nx;
                nz = -nz;
              }
              bestU = u;
              bestNx = nx;
              bestNz = nz;
              hitSeg = seg;
            }

            if (!hitSeg) break;
            const sideCur = (localPt.x - hitSeg.x1) * bestNx + (localPt.z - hitSeg.z1) * bestNz;
            const push = (railRadius + 0.008) - sideCur;
            if (push > 0) {
              localPt.x += bestNx * push;
              localPt.z += bestNz * push;
            }
            const vn = localVel.x * bestNx + localVel.z * bestNz;
            if (vn < 0) {
              localVel.x -= bestNx * vn;
              localVel.z -= bestNz * vn;
            }
            pushedAny = true;
          }
        }

        // 2. 3-iteration closest-point pushback keeps corners & railing thickness strictly solid
        for (let iter = 0; iter < 3; iter++) {
          for (const seg of st.model.railings) {
            const abx = seg.x2 - seg.x1;
            const abz = seg.z2 - seg.z1;
            const lenSq = abx * abx + abz * abz;
            const t = lenSq > 1e-6
              ? THREE.MathUtils.clamp(((localPt.x - seg.x1) * abx + (localPt.z - seg.z1) * abz) / lenSq, 0, 1)
              : 0;
            const yMin = seg.y1Min + (seg.y2Min - seg.y1Min) * t;
            const yMax = seg.y1Max + (seg.y2Max - seg.y1Max) * t;
            if (localPt.y + 0.85 < yMin || localPt.y > yMax) continue;

            const cx = seg.x1 + abx * t;
            const cz = seg.z1 + abz * t;
            const dx = localPt.x - cx;
            const dz = localPt.z - cz;
            const distSq = dx * dx + dz * dz;
            if (distSq < railRadius * railRadius) {
              let nx = 0;
              let nz = 0;
              let dist = Math.sqrt(distSq);
              if (dist > 1e-4) {
                nx = dx / dist;
                nz = dz / dist;
              } else {
                const segLen = Math.sqrt(lenSq) || 1;
                nx = -abz / segLen;
                nz = abx / segLen;
                if ((prevLocal.x - cx) * nx + (prevLocal.z - cz) * nz < 0) {
                  nx = -nx;
                  nz = -nz;
                }
                dist = 0;
              }
              const push = railRadius - dist;
              localPt.x += nx * push;
              localPt.z += nz * push;
              const vn = localVel.x * nx + localVel.z * nz;
              if (vn < 0) {
                localVel.x -= nx * vn;
                localVel.z -= nz * vn;
              }
              pushedAny = true;
            }
          }
        }
        if (pushedAny) {
          this.playerPos.copy(localPt).applyQuaternion(st.quat).add(st.basePos);
          this.playerVel.copy(localVel).applyQuaternion(st.quat);
        }
      }
    }

    // Solid hover-ship outer hull side walls (prevent walking through hull below open deck)
    if (this.shipEntities.size > 0) {
      const localPt = this._v4;
      const localVel = this._v3;
      const hullPadX = SHIP_HULL_HALF_W + bodyColR * 0.9;
      const hullPadZ = SHIP_HULL_HALF_L + bodyColR * 0.9;
      for (const sh of this.shipEntities.values()) {
        if (this.playerPos.distanceToSquared(sh.pos) > 85) continue;
        localPt.copy(this.playerPos).sub(sh.pos).applyQuaternion(sh.invQuat);
        if (localPt.y < -0.5 || localPt.y > SHIP_DECK_Y - 0.14) continue;
        if (Math.abs(localPt.x) < hullPadX && Math.abs(localPt.z) < hullPadZ) {
          localVel.copy(this.playerVel).applyQuaternion(sh.invQuat);
          const penX = hullPadX - Math.abs(localPt.x);
          const penZ = hullPadZ - Math.abs(localPt.z);
          if (penX < penZ) {
            const sx = localPt.x >= 0 ? 1 : -1;
            localPt.x = sx * hullPadX;
            if (localVel.x * sx < 0) localVel.x = 0;
          } else {
            const sz = localPt.z >= 0 ? 1 : -1;
            localPt.z = sz * hullPadZ;
            if (localVel.z * sz < 0) localVel.z = 0;
          }
          this.playerPos.copy(localPt).applyQuaternion(sh.quat).add(sh.pos);
          this.playerVel.copy(localVel).applyQuaternion(sh.quat);
        }
      }
    }

    // Solid physical unicorn bodies on Solis (cats collide realistically with chest/flanks/legs instead of passing through!)
    if (this.activePlanet === 'ember' && this.unicornEntities.size > 0) {
      const serverNowCol = Date.now() + this.serverTimeOffsetMs;
      const lPt = this._houseTmpA;
      const lVel = this._houseTmpB;
      const invQ = this._q1;
      for (const ent of this.unicornEntities.values()) {
        if (ent.id === this.activeUnicornRideId) continue;
        if (this.playerPos.distanceToSquared(ent.rig.root.position) > 30) continue;
        invQ.copy(ent.rig.root.quaternion).invert();
        lPt.copy(this.playerPos).sub(ent.rig.root.position).applyQuaternion(invQ);
        const growth = getUnicornGrowthProgress(ent.state.bornAt, ent.state.isFounder, serverNowCol);
        const sc = ent.state.dna.morphology.heightScale * getUnicornVisualScale(growth);
        const maxH = 2.65 * sc;
        if (lPt.y < -0.55 || lPt.y > maxH) continue;
        const rx = 0.56 * ent.state.dna.morphology.bodyGirth * sc + bodyColR * 0.92;
        const rz = 1.44 * ent.state.dna.morphology.bodyLength * sc + bodyColR * 0.92;
        const nx = lPt.x / rx;
        const nz = lPt.z / rz;
        const ellipSq = nx * nx + nz * nz;
        if (ellipSq < 1.0) {
          const ellipLen = Math.sqrt(ellipSq);
          let px: number;
          let pz: number;
          if (ellipLen < 1e-4) {
            px = rx;
            pz = 0;
          } else {
            px = (lPt.x / ellipLen);
            pz = (lPt.z / ellipLen);
          }
          // Outward ellipse surface normal in unicorn local space
          let gnx = px / (rx * rx);
          let gnz = pz / (rz * rz);
          const gl = Math.hypot(gnx, gnz) || 1;
          gnx /= gl;
          gnz /= gl;
          lPt.x = px;
          lPt.z = pz;
          lVel.copy(this.playerVel).applyQuaternion(invQ);
          const vn = lVel.x * gnx + lVel.z * gnz;
          if (vn < 0) {
            lVel.x -= gnx * vn;
            lVel.z -= gnz * vn;
          }
          this.playerPos.copy(lPt).applyQuaternion(ent.rig.root.quaternion).add(ent.rig.root.position);
          this.playerVel.copy(lVel).applyQuaternion(ent.rig.root.quaternion);
        }
      }
    }

    // Bulletproof physical house walls, glass window blockers, closed/swinging doors & interior ceiling
    if (this.activePlanet === 'main' && this.houseEntities.size > 0) {
      const lPt = this._houseTmpA;
      const lVel = this._houseTmpB;
      const lPrev = this._houseTmpC;
      const pad = Math.max(bodyColR * 1.06, 0.44);
      const catHeadH = 0.88;
      for (const h of this.houseEntities.values()) {
        if (this.playerUp.dot(h.dir) < 0.94) continue;
        lPt.copy(this.playerPos).sub(h.basePos).applyQuaternion(h.invQuat);
        lPrev.copy(this._housePrevWorldPos).sub(h.basePos).applyQuaternion(h.invQuat);
        if (
          Math.abs(lPt.x) > HOUSE_HALF_W + 3.0 && Math.abs(lPrev.x) > HOUSE_HALF_W + 3.0 ||
          Math.abs(lPt.z) > HOUSE_HALF_D + 3.0 && Math.abs(lPrev.z) > HOUSE_HALF_D + 3.0 ||
          lPt.y < -1.2 ||
          lPt.y > HOUSE_ROOF_PEAK_Y + 1.2
        ) {
          continue;
        }
        lVel.copy(this.playerVel).applyQuaternion(h.invQuat);
        let modified = false;

        // Collect all solid boxes (walls + glass window blockers + any closed or mostly-closed doors!)
        const frontSolid = !h.state.frontOpen || Math.abs(h.frontAngle) < 0.85;
        const leftSolid = !h.state.roomLeftOpen || Math.abs(h.leftAngle) < 0.85;
        const rightSolid = !h.state.roomRightOpen || Math.abs(h.rightAngle) < 0.85;

        const solidBoxes: HouseWallBox[] = [
          ...h.model.wallBoxes,
          ...h.model.windowBlockerBoxes,
        ];
        if (frontSolid) solidBoxes.push(h.model.frontDoorBox);
        if (leftSolid) solidBoxes.push(h.model.leftDoorBox);
        if (rightSolid) solidBoxes.push(h.model.rightDoorBox);

        // 1. Swept ray anti-tunneling check so fast sprints/jumps can NEVER cross a wall or closed door
        const moveSq = (lPt.x - lPrev.x) ** 2 + (lPt.z - lPrev.z) ** 2;
        if (moveSq > 1e-6 && moveSq < 16.0) {
          const hitT = raycastHouseWallBoxes(
            lPrev.x, lPrev.y + 0.36, lPrev.z,
            lPt.x, lPt.y + 0.36, lPt.z,
            solidBoxes,
          );
          if (hitT !== null) {
            const safeT = Math.max(0, hitT - 0.08);
            lPt.x = lPrev.x + (lPt.x - lPrev.x) * safeT;
            lPt.z = lPrev.z + (lPt.z - lPrev.z) * safeT;
            lVel.x *= 0.1;
            lVel.z *= 0.1;
            modified = true;
          }
        }

        // 2. Two-pass circle-vs-AABB pushback (handles corners cleanly from inside & outside!)
        const resolvePass = () => {
          for (let i = 0; i < solidBoxes.length; i++) {
            const b = solidBoxes[i];
            if (lPt.y + catHeadH < b.minY - 0.12 || lPt.y > b.maxY + 0.04) continue;
            const minX = b.minX - pad;
            const maxX = b.maxX + pad;
            const minZ = b.minZ - pad;
            const maxZ = b.maxZ + pad;
            if (lPt.x > minX && lPt.x < maxX && lPt.z > minZ && lPt.z < maxZ) {
              const penLeft = lPt.x - minX;
              const penRight = maxX - lPt.x;
              const penBack = lPt.z - minZ;
              const penFront = maxZ - lPt.z;
              const minPen = Math.min(penLeft, penRight, penBack, penFront);
              if (minPen === penLeft) {
                lPt.x = minX;
                if (lVel.x > 0) lVel.x = 0;
              } else if (minPen === penRight) {
                lPt.x = maxX;
                if (lVel.x < 0) lVel.x = 0;
              } else if (minPen === penBack) {
                lPt.z = minZ;
                if (lVel.z > 0) lVel.z = 0;
              } else {
                lPt.z = maxZ;
                if (lVel.z < 0) lVel.z = 0;
              }
              modified = true;
            }
          }
        };
        resolvePass();
        resolvePass();

        // Keep cat head cleanly beneath ceiling slab when jumping inside
        if (
          Math.abs(lPt.x) < HOUSE_INNER_HALF_W &&
          Math.abs(lPt.z) < HOUSE_INNER_HALF_D &&
          lPt.y < HOUSE_CEIL_Y &&
          lPt.y + catHeadH > HOUSE_CEIL_Y - 0.06
        ) {
          lPt.y = HOUSE_CEIL_Y - catHeadH - 0.06;
          if (lVel.y > 0) lVel.y = 0;
          modified = true;
        }

        if (modified) {
          this.playerPos.copy(lPt).applyQuaternion(h.quat).add(h.basePos);
          this.playerVel.copy(lVel).applyQuaternion(h.quat);
        }
      }
    }

    // Keep player position flush on active planet sphere direction
    // (Use planet2Center / _zeroVec directly — NEVER _v5, because sampleGroundAt overwrites _v5!)
    const pCenterFinal = this.activePlanet === 'ember' ? this.planet2Center : this._zeroVec;
    this.playerUp.copy(this.playerPos).sub(pCenterFinal).normalize();
    const finalGround = this.sampleGroundAt(this.playerUp, this.playerPos.distanceTo(pCenterFinal));
    this.isOnSlideDeck = Boolean(finalGround.onSlideDeck);
    if (this.playerPos.distanceTo(pCenterFinal) < finalGround.radius) {
      this.playerPos.copy(pCenterFinal).addScaledVector(this.playerUp, finalGround.radius);
      this.isGrounded = true;
      this.standingOnShipId = typeof finalGround.shipId === 'number' ? finalGround.shipId : null;
    }
    this.coyoteTimeLeft = this.isGrounded ? 0.12 : Math.max(0, this.coyoteTimeLeft - delta);

    // 6. Compute exact 4-paw slope pitch & roll from the cat's actual footprint on terrain!
    const pawHalfZ = collider.bodyHalfLength * 0.92;
    const pawHalfX = collider.bodyRadius * 0.85;
    const rightVec = this._right.crossVectors(this.playerUp, this.playerForward).normalize();

    const samplePawR = (ox: number, oz: number): number => {
      const pt = this._v3
        .copy(this.playerPos)
        .sub(pCenterFinal)
        .addScaledVector(rightVec, ox)
        .addScaledVector(this.playerForward, oz)
        .normalize();
      return this.sampleGroundAt(pt, this.playerPos.distanceTo(pCenterFinal) + 0.5).radius;
    };

    const rFront = (samplePawR(-pawHalfX, pawHalfZ) + samplePawR(pawHalfX, pawHalfZ)) * 0.5;
    const rBack = (samplePawR(-pawHalfX, -pawHalfZ) + samplePawR(pawHalfX, -pawHalfZ)) * 0.5;
    const rLeft = (samplePawR(-pawHalfX, pawHalfZ) + samplePawR(-pawHalfX, -pawHalfZ)) * 0.5;
    const rRight = (samplePawR(pawHalfX, pawHalfZ) + samplePawR(pawHalfX, -pawHalfZ)) * 0.5;

    const targetPitchSlope = Math.max(-0.55, Math.min(0.55, Math.atan2(rBack - rFront, pawHalfZ * 2)));
    const targetRollSlope = Math.max(-0.42, Math.min(0.42, Math.atan2(rRight - rLeft, pawHalfX * 2)));

    // 7. Apply transform & update fluid unique cat animations + paw-synced footsteps!
    this.buildOrientationFromUpForward(this._q1, this.playerUp, this.playerForward);
    this.localRig.root.position.copy(this.playerPos);
    this.localRig.root.quaternion.copy(this._q1);

    // Contact shadow fades softly higher in the air
    const altitude = Math.max(0, this.playerPos.distanceTo(pCenterFinal) - finalGround.radius);
    const shMat = this.localRig.contactShadow.material as THREE.MeshBasicMaterial;
    shMat.opacity = Math.max(0.14, 0.72 - altitude * 0.06);
    this.localRig.contactShadow.position.y = -altitude + 0.05;

    if (this.emoteTimeLeft > 0) {
      this.emoteTimeLeft = Math.max(0, this.emoteTimeLeft - delta);
      if (this.emoteTimeLeft === 0) this.currentEmote = null;
    }

    const horSpeed = tangentVel.length();
    // Strength NEVER decreases or resets!
    // On Solis (3× gravity & heat): arriving unadapted (0%) drains ENERGY (never strength!) faster
    // when running, walking, and especially climbing hills; running/climbing slowly adapts up to 100%,
    // reducing energy drain and raising athletic potential!
    const adaptNorm = Math.min(1, this.selfStats.staminaAdaptation / 100);
    const solisDrainFactor = isOnSolis ? 1.0 - solisAdapt * 0.62 : 0;
    const solisPotentialMult = 1.0 + solisAdapt * 0.35;
    const curRForStats = this.playerPos.distanceTo(pCenterFinal);
    if (this.isGrounded && horSpeed > 0.5 && !this.isRagdoll) {
      const stepDist = horSpeed * delta;
      this.selfStats.distanceRunM += stepDist;
      const climbGain = curRForStats - this.prevRadialForClimb;
      if (climbGain > 0.002 && climbGain < 1.5 && this.currentSurface !== 'trampoline' && this.activeTrampolineIdx === null) {
        this.selfStats.hillClimbM += climbGain;
        this.selfStats.staminaAdaptation = Math.min(100, this.selfStats.staminaAdaptation + climbGain * 0.16);
        this.selfStats.strength = Math.min(9999, this.selfStats.strength + climbGain * 0.015 * solisPotentialMult);
        if (isOnSolis) {
          // Climbing hills on Solis drains EXTRA energy (NOT strength!) and slowly adapts the cat
          const hillEnergyCost = climbGain * (6.8 * solisDrainFactor);
          this.selfStats.energy = Math.max(0, this.selfStats.energy - hillEnergyCost);
          this.selfStats.solisAdaptation = Math.min(100, (this.selfStats.solisAdaptation ?? 0) + climbGain * 0.24);
        }
      }
      if (wantsRun) {
        const baseDrain = 4.2 * (1 - adaptNorm * 0.84);
        const solisRunDrain = isOnSolis ? 7.2 * solisDrainFactor : 0;
        this.selfStats.energy = Math.max(0, this.selfStats.energy - (baseDrain + solisRunDrain) * delta);
        this.selfStats.staminaAdaptation = Math.min(100, this.selfStats.staminaAdaptation + stepDist * 0.014);
        if (isOnSolis) {
          // Slowly adapt to Solis while running (~33% after ~1040m, 100% after ~3125m)
          this.selfStats.solisAdaptation = Math.min(100, (this.selfStats.solisAdaptation ?? 0) + stepDist * 0.032);
        }
      } else if (isOnSolis) {
        // Even walking in Solis's 3× gravity & heat gently drains energy until adapted
        const walkSolisDrain = 1.6 * solisDrainFactor;
        this.selfStats.energy = Math.max(0, this.selfStats.energy - walkSolisDrain * delta);
        this.selfStats.solisAdaptation = Math.min(100, (this.selfStats.solisAdaptation ?? 0) + stepDist * 0.008);
      } else if (this.selfStats.energy < 100) {
        this.selfStats.energy = Math.min(100, this.selfStats.energy + 3.4 * delta);
      }
      this.statsDirty = true;
    } else if (this.selfStats.energy < 100) {
      // Stopped / resting recovers energy (slightly slower in Solis heat until adapted)
      const baseRecover = this.currentEmote === 'sleep' ? 9.0 : 5.4;
      const recoverRate = isOnSolis ? baseRecover * (0.65 + 0.35 * solisAdapt) : baseRecover;
      this.selfStats.energy = Math.min(100, this.selfStats.energy + recoverRate * delta);
      this.statsDirty = true;
    }
    this.prevRadialForClimb = curRForStats;

    updateCatAnimation(this.localRig, {
      delta,
      elapsed: this.totalElapsed,
      horizontalSpeed: horSpeed,
      verticalVel: radialVel,
      isGrounded: this.isGrounded,
      isRunning: wantsRun,
      isRagdoll: this.isRagdoll,
      isFainted: this.faintTimeLeft > 0,
      isBiting: this.biteAnimTimer > 0,
      emote: this.currentEmote,
      emoteTimeLeft: this.emoteTimeLeft,
      targetPitchSlope,
      targetRollSlope,
      onPawStep: () => {
        if (this.isGrounded && horSpeed > 0.8 && !blockedMovement) {
          this.audio.playFootstep(this.currentSurface, this.isRunning, Math.min(1.1, horSpeed / 6.5));
        }
      },
    });

    this.wasGroundedPrev = this.isGrounded;
  }

  private stepPlaygroundVisuals(delta: number): void {
    const dt = Math.min(0.05, delta);
    const seesawMaxAng = 0.275;
    const subSteps = 4;
    const subDt = dt / subSteps;

    // Keyboard rocking shortcut (W / ArrowUp) while riding a seesaw
    if (this.activeSeesawRide && (this.keys.has('KeyW') || this.keys.has('ArrowUp'))) {
      const nowMs = performance.now();
      if (nowMs - this.lastSeesawKeyRockMs >= 320) {
        this.lastSeesawKeyRockMs = nowMs;
        this.rockSeesaw();
      }
    }

    // 100% fluid client-predicted seesaw physics (matches server 1:1, zero rubber-banding!)
    const nowMsPg = performance.now();
    for (const ss of this.seesawEntities.values()) {
      const nA = ss.state.seatsA.filter(Boolean).length;
      const nB = ss.state.seatsB.filter(Boolean).length;
      const diff = nA - nB;
      const prevDispAng = ss.displayAngle;
      let ang = ss.displayAngle;
      let vel = ss.displayAngVel;

      for (let s = 0; s < subSteps; s++) {
        if (nA === 0 && nB === 0) {
          vel += (-14.0 * ang - 5.5 * vel) * subDt;
          ss.displayRockPhase = 0;
        } else if (diff === 0) {
          ss.displayRockPhase += subDt * 2.1;
          const target = Math.sin(ss.displayRockPhase) * (seesawMaxAng * 0.85);
          vel += (-10.0 * (ang - target) - 2.6 * vel) * subDt;
        } else if (nA === 0 || nB === 0) {
          const heavy = Math.max(nA, nB);
          const sign = Math.sign(diff);
          const target = sign * seesawMaxAng;
          const stiff = heavy === 1 ? 10 : heavy === 2 ? 22 : 38;
          const damp = heavy === 1 ? 5.2 : heavy === 2 ? 4.4 : 4.2;
          vel += (-stiff * (ang - target) - damp * vel) * subDt;
          ss.displayRockPhase = 0;
        } else {
          const absDiff = Math.abs(diff);
          const heavy = Math.max(nA, nB);
          const sign = Math.sign(diff);
          const target = sign * seesawMaxAng;
          if (ss.displayRockPhase > 0 && ss.displayRockPhase < 2.4) {
            ss.displayRockPhase += subDt;
            const tug = Math.sin(ss.displayRockPhase * 5.2) * (1 - ss.displayRockPhase / 2.4) * (absDiff >= 2 ? 0.08 : 0.16);
            const tugTarget = target * (0.35 + 0.65 * (ss.displayRockPhase / 2.4)) - sign * tug;
            const speedStiff = absDiff >= 2 ? 28 : heavy === 3 ? 16 : 11;
            vel += (-speedStiff * (ang - tugTarget) - 4.0 * vel) * subDt;
          } else {
            const speedStiff = absDiff >= 2 ? 32 : heavy === 3 ? 24 : 15;
            const damp = absDiff >= 2 ? 4.2 : 4.8;
            vel += (-speedStiff * (ang - target) - damp * vel) * subDt;
          }
        }
        ang += vel * subDt;
        if (ang > seesawMaxAng) {
          ang = seesawMaxAng;
          vel = Math.abs(vel) > 0.18 ? -Math.abs(vel) * 0.34 : 0;
        } else if (ang < -seesawMaxAng) {
          ang = -seesawMaxAng;
          vel = Math.abs(vel) > 0.18 ? Math.abs(vel) * 0.34 : 0;
        }
      }
      if (Math.abs(ang) < 0.001 && Math.abs(vel) < 0.002 && nA === 0 && nB === 0) {
        ang = 0;
        vel = 0;
      }

      // Gentle frame-synced server drift reconciliation (never snaps or pulls backward during play!)
      if (this.connected && ss.hasServerState && nowMsPg - ss.lastLocalRockMs > 380) {
        const err = ss.state.angle - ang;
        const absErr = Math.abs(err);
        if (absErr > 0.45) {
          ang = ss.state.angle;
          vel = ss.state.angularVel;
          ss.displayRockPhase = ss.state.rockPhase;
        } else if (absErr > 0.025) {
          const blend = 1 - Math.exp(-3.2 * dt);
          ang += err * blend;
          vel += (ss.state.angularVel - vel) * blend;
        }
      }

      ss.displayAngle = ang;
      ss.displayAngVel = vel;
      if (!this.connected) {
        ss.state.angle = ang;
        ss.state.angularVel = vel;
        ss.state.rockPhase = ss.displayRockPhase;
      }

      const isRidingThis = Boolean(this.activeSeesawRide && this.activeSeesawRide.id === ss.id);
      if (Math.abs(ang - prevDispAng) > 0.0001 || isRidingThis) {
        ss.model.beamPivot.rotation.z = -ang;
        ss.model.group.updateMatrixWorld(true);
      }
    }

    // Natural real-world pendulum physics for 3-tier swings (matches server 1:1!)
    // Short & lively initial arcs; progressively faster & higher as player pumps!
    const swingGOverL = 12.2;
    const swingTargetAng = 1.38;
    const swingMaxAng = 1.44;
    const swingMaxVel = 5.10;
    const swingLinDrag = 0.085;
    const swingQuadDrag = 0.042;
    const swingMaxEnergy = swingGOverL * (1 - Math.cos(swingTargetAng));

    const keyHoldPump = Boolean(this.activeSwingRide && (this.keys.has('KeyW') || this.keys.has('ArrowUp')));
    const holdingPump = Boolean(this.activeSwingRide && (this.swingPumpHeld || keyHoldPump));

    if (holdingPump && this.activeSwingRide && this.connected && nowMsPg - this.lastSwingKeyPumpMs >= 220) {
      this.lastSwingKeyPumpMs = nowMsPg;
      this.lastLocalSwingPumpMs = nowMsPg;
      this.multiplayer.pumpSwing();
    }

    const inLocalPumpGrace = holdingPump || nowMsPg - this.lastLocalSwingPumpMs < 460;
    for (const sw of this.swingEntities.values()) {
      const localRidingIdx =
        this.activeSwingRide && this.activeSwingRide.id === sw.id
          ? this.activeSwingRide.level * 3 + this.activeSwingRide.seatIdx
          : -1;
      let anyMoved = localRidingIdx !== -1;

      for (let i = 0; i < sw.displayAngles.length; i++) {
        const prevAng = sw.displayAngles[i];
        let ang = prevAng;
        let vel = sw.displayAngVels[i];
        const isLocalHolding = holdingPump && i === localRidingIdx;
        if (Math.abs(ang) < 0.0008 && Math.abs(vel) < 0.002 && !isLocalHolding) {
          ang = 0;
          vel = 0;
        } else {
          for (let s = 0; s < subSteps; s++) {
            let pumpAcc = 0;
            if (isLocalHolding) {
              const energy = 0.5 * vel * vel + swingGOverL * (1 - Math.cos(ang));
              const headroom = Math.max(0, 1 - energy / swingMaxEnergy);
              const phase = 0.38 + 0.62 * Math.pow(Math.max(0, Math.cos(ang)), 1.25);
              const dir =
                Math.abs(vel) > 0.12
                  ? Math.sign(vel)
                  : Math.abs(ang) > 0.08
                    ? -Math.sign(ang)
                    : -1;
              pumpAcc = dir * 3.65 * phase * Math.pow(headroom, 0.72);
            }
            const drag = -(swingLinDrag + swingQuadDrag * Math.abs(vel)) * vel;
            const acc = -swingGOverL * Math.sin(ang) + drag + pumpAcc;
            vel = Math.max(-swingMaxVel, Math.min(swingMaxVel, vel + acc * subDt));
            ang += vel * subDt;
            if (ang > swingMaxAng) {
              ang = swingMaxAng;
              if (vel > 0) vel = -vel * 0.12;
            } else if (ang < -swingMaxAng) {
              ang = -swingMaxAng;
              if (vel < 0) vel = -vel * 0.12;
            }
          }
        }

        // Silky frame-synced drift reconciliation ONLY inside tick (zero WS async jumps!)
        if (this.connected && sw.hasServerState && !(i === localRidingIdx && inLocalPumpGrace)) {
          const err = sw.state.angles[i] - ang;
          const absErr = Math.abs(err);
          if (absErr > 0.95) {
            ang = sw.state.angles[i];
            vel = sw.state.angVels[i];
          } else if (absErr > 0.03) {
            const blend = 1 - Math.exp(-(i === localRidingIdx ? 2.4 : 5.0) * dt);
            ang += err * blend;
            vel += (sw.state.angVels[i] - vel) * blend;
          }
        }

        sw.displayAngles[i] = ang;
        sw.displayAngVels[i] = vel;
        if (Math.abs(ang - prevAng) > 0.0001) {
          sw.model.pivots[i].rotation.x = ang;
          anyMoved = true;
        }
      }
      if (anyMoved) {
        sw.model.group.updateMatrixWorld(true);
      }
    }

    // Smoothly animate house doors, interior sliding latch bolts, and distinct hanging keys
    const doorAlpha = 1 - Math.exp(-8.5 * delta);
    const boltAlpha = 1 - Math.exp(-16 * delta);
    for (const h of this.houseEntities.values()) {
      const fTarget = h.state.frontOpen ? -Math.PI * 0.54 : 0;
      const lTarget = h.state.roomLeftOpen ? -Math.PI * 0.52 : 0;
      const rTarget = h.state.roomRightOpen ? Math.PI * 0.52 : 0;
      const bTarget = h.state.frontLocked ? HOUSE_DOOR_W - 0.16 : HOUSE_DOOR_W - 0.36;

      h.frontAngle += (fTarget - h.frontAngle) * doorAlpha;
      h.leftAngle += (lTarget - h.leftAngle) * doorAlpha;
      h.rightAngle += (rTarget - h.rightAngle) * doorAlpha;
      h.boltX += (bTarget - h.boltX) * boltAlpha;

      h.model.frontDoorPivot.rotation.y = h.frontAngle;
      h.model.leftDoorPivot.rotation.y = h.leftAngle;
      h.model.rightDoorPivot.rotation.y = h.rightAngle;
      h.model.latchBoltMesh.position.x = h.boltX;

      const showKey = !h.state.keyOwnerId;
      h.model.keyHangGroup.visible = showKey;
      if (showKey) {
        h.model.keyHangGroup.rotation.z = Math.sin(this.totalElapsed * 1.4 + h.data.id * 1.7) * 0.045;
      }
    }
  }

  private stepShips(delta: number): void {
    const dt = Math.min(0.05, delta);
    const nowMs = performance.now();

    for (const sh of this.shipEntities.values()) {
      sh.prevPos.copy(sh.pos);
      sh.prevQuat.copy(sh.quat);
      sh.invPrevQuat.copy(sh.invQuat);

      const isLocallyDriven = Boolean(
        this.activeShipRide && this.activeShipRide.id === sh.id && this.activeShipRide.isDriver,
      );

      let steerRollTarget = 0;
      let steerPitchTarget = 0;
      let yokeTarget = 0;
      let forwardSpeedRatio = 0;

      if (isLocallyDriven) {
        // Compute exact altitude above BOTH Planeta Gatuno and Solis
        const mainDir = this._shipTmpA.copy(sh.pos).normalize();
        const mainGroundR = getPlanetSurfaceRadius(mainDir.x, mainDir.y, mainDir.z);
        const mainAlt = sh.pos.length() - mainGroundR;

        const p2Dir = this._shipTmpB.copy(sh.pos).sub(this.planet2Center);
        const p2Dist = p2Dir.length();
        p2Dir.multiplyScalar(1 / Math.max(1e-5, p2Dist));
        const p2GroundR = getPlanet2SurfaceRadius(p2Dir.x, p2Dir.y, p2Dir.z);
        const p2Alt = p2Dist - p2GroundR;

        const inMainAtmo = mainAlt < SHIP_GRAVITY_MAX_ALT;
        const inSolisAtmo = p2Alt < PLANET2_SHIP_GRAVITY_MAX_ALT;
        const inSpace = !inMainAtmo && !inSolisAtmo;

        // Read WASD / Arrow / Mobile Joystick steering
        let inX = 0;
        let inZ = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inZ += 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inZ -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
        if (Math.abs(this.joystickX) > 0.05 || Math.abs(this.joystickY) > 0.05) {
          inX = this.joystickX;
          inZ = -this.joystickY;
        }
        const inputLen = Math.min(1, Math.hypot(inX, inZ));
        const wantUp = this.shipThrustUp || this.keys.has('Space');
        const wantDown = this.shipThrustDown || this.keys.has('KeyC');
        sh.thrustUp = wantUp;
        sh.thrustDown = wantDown;
        sh.isInSpace = inSpace;

        if (inSpace) {
          // FREE ZERO-GRAVITY INTERPLANETARY FLIGHT:
          // Ship does NOT get pulled or rotated by either planet it left!
          if (!this.shipWasInSpace) {
            this.spaceRefUp.set(0, 1, 0).applyQuaternion(sh.quat).normalize();
            this.playerUp.copy(this.spaceRefUp);
            this.shipWasInSpace = true;
          }
          const refUp = this._v1.copy(this.spaceRefUp);
          const curShipFwd = this._v2.set(0, 0, 1).applyQuaternion(sh.quat);
          this.reorthogonalizeTangent(curShipFwd, refUp);

          // True 3D camera steering so looking directly at Solis (or Planeta Gatuno) flies straight there!
          const cam3DFwd = this._v3;
          this.camera.getWorldDirection(cam3DFwd).normalize();
          const camRight = this._right.crossVectors(cam3DFwd, refUp);
          if (camRight.lengthSq() < 1e-4) {
            camRight.set(1, 0, 0);
          } else {
            camRight.normalize();
          }

          const moveDir = this._moveDir.set(0, 0, 0);
          if (inputLen > 0.06) {
            moveDir.addScaledVector(cam3DFwd, inZ).addScaledVector(camRight, inX).normalize();
          }

          // Smooth high-speed deep-space cruise (zero gravity, glides freely in any 3D direction)
          const spaceCruiseSpeed = 105.0;
          const targetVel = this._v4.copy(moveDir).multiplyScalar(spaceCruiseSpeed * inputLen);
          if (wantUp) targetVel.addScaledVector(refUp, 56.0);
          else if (wantDown) targetVel.addScaledVector(refUp, -56.0);

          const hasThrust = inputLen > 0.06 || wantUp || wantDown;
          const dampRate = hasThrust ? 5.2 : 3.2;
          sh.vel.lerp(targetVel, 1 - Math.exp(-dampRate * dt));
          if (!hasThrust && sh.vel.lengthSq() < 0.01) sh.vel.set(0, 0, 0);

          sh.pos.addScaledVector(sh.vel, dt);

          // Soft separation from other ships
          for (const other of this.shipEntities.values()) {
            if (other.id === sh.id) continue;
            const sep = this._v5.copy(sh.pos).sub(other.pos);
            const dSq = sep.lengthSq();
            const minSep = 6.2;
            if (dSq < minSep * minSep && dSq > 1e-4) {
              const d = Math.sqrt(dSq);
              sh.pos.addScaledVector(sep, (minSep - d) / d);
            }
          }

          // Steer ship nose smoothly toward horizontal heading while keeping deck level to spaceRefUp
          if (inputLen > 0.08) {
            const horizMove = this._shipTmpC.copy(moveDir);
            const moveVertComp = horizMove.dot(refUp);
            horizMove.addScaledVector(refUp, -moveVertComp);
            if (horizMove.lengthSq() > 0.015) {
              horizMove.normalize();
              const turnCross = this._v5.crossVectors(curShipFwd, horizMove).dot(refUp);
              curShipFwd.lerp(horizMove, Math.min(1, dt * 6.2));
              this.reorthogonalizeTangent(curShipFwd, refUp);
              steerRollTarget = THREE.MathUtils.clamp(-turnCross * 0.16, -0.15, 0.15);
              yokeTarget = THREE.MathUtils.clamp(turnCross * 0.85, -0.75, 0.75);
            }
            steerPitchTarget = THREE.MathUtils.clamp(-moveVertComp * 0.42, -0.45, 0.45);
          } else {
            steerPitchTarget = wantUp ? -0.12 : wantDown ? 0.12 : 0;
          }
          forwardSpeedRatio = Math.min(1, sh.vel.length() / 42.0);

          // Lock ship orientation to frozen spaceRefUp — zero rotation/orbiting around departed planet!
          this.buildOrientationFromUpForward(sh.quat, refUp, curShipFwd);
          sh.invQuat.copy(sh.quat).invert();
        } else {
          // ATMOSPHERIC PLANET FLIGHT (either Planeta Gatuno OR Solis!)
          this.shipWasInSpace = false;
          const shipPlanet: 'main' | 'ember' =
            inSolisAtmo && (!inMainAtmo || p2Alt < mainAlt) ? 'ember' : 'main';
          const shipCenter = shipPlanet === 'ember' ? this.planet2Center : this._zeroVec;
          const up = this._v1.copy(sh.pos).sub(shipCenter).normalize();
          const curShipFwd = this._v2.set(0, 0, 1).applyQuaternion(sh.quat);
          this.reorthogonalizeTangent(curShipFwd, up);

          const camFwd = this._v3.copy(this.camForwardBasis);
          this.reorthogonalizeTangent(camFwd, up);
          const camRight = this._right.crossVectors(camFwd, up).normalize();

          const moveDir = this._moveDir.set(0, 0, 0);
          if (inputLen > 0.06) {
            moveDir.addScaledVector(camFwd, inZ).addScaledVector(camRight, inX).normalize();
          }

          let vRad = sh.vel.dot(up);
          const vHoriz = this._v4.copy(sh.vel).addScaledVector(up, -vRad);

          const shipGravMaxAlt = shipPlanet === 'ember' ? PLANET2_SHIP_GRAVITY_MAX_ALT : SHIP_GRAVITY_MAX_ALT;
          const shipGravAccel = shipPlanet === 'ember' ? PLANET2_SHIP_GRAVITY_ACCEL : SHIP_GRAVITY_ACCEL;
          const groundR = shipPlanet === 'ember' ? p2GroundR : mainGroundR;
          const alt = Math.max(0, shipPlanet === 'ember' ? p2Alt : mainAlt);
          const gravFactor = Math.max(0, Math.min(1, 1 - Math.max(0, alt - (shipGravMaxAlt - 30)) / 30));

          if (wantUp) {
            // On Solis (3× gravity), thrusters push harder so takeoff is possible yet weighty
            const upAccel = shipPlanet === 'ember' ? 66.0 : 38.0;
            vRad = Math.min(34.0, vRad + upAccel * dt);
          } else if (wantDown) {
            vRad = Math.max(-30.0, vRad - 34.0 * dt);
          } else if (alt > 0.04 || vRad > 0.02) {
            // Inside planet gravity (3× stronger on Solis!)
            const maxFall = shipPlanet === 'ember' ? -58.0 : -38.0;
            vRad = Math.max(maxFall, vRad - shipGravAccel * gravFactor * dt);
          } else {
            vRad = 0;
          }

          const maxCruise = alt > 0.25 || wantUp ? 36.0 : 18.0;
          const targetHoriz = this._v5.copy(moveDir).multiplyScalar(maxCruise * inputLen);
          const hAccel = inputLen > 0.06 ? 8.2 : alt > 0.25 ? 2.8 : 9.5;
          vHoriz.lerp(targetHoriz, 1 - Math.exp(-hAccel * dt));

          if (inputLen > 0.08) {
            const turnCross = this._v5.crossVectors(curShipFwd, moveDir).dot(up);
            const turnRate = Math.min(1, dt * 6.8);
            curShipFwd.lerp(moveDir, turnRate);
            this.reorthogonalizeTangent(curShipFwd, up);
            steerRollTarget = THREE.MathUtils.clamp(-turnCross * 0.18, -0.16, 0.16);
            yokeTarget = THREE.MathUtils.clamp(turnCross * 0.85, -0.75, 0.75);
          }
          steerPitchTarget = THREE.MathUtils.clamp(
            (wantUp ? -0.08 : wantDown ? 0.08 : 0) + inputLen * 0.05,
            -0.13,
            0.13,
          );
          forwardSpeedRatio = Math.min(1, vHoriz.length() / 28.0);

          sh.vel.copy(vHoriz).addScaledVector(up, vRad);
          sh.pos.addScaledVector(sh.vel, dt);

          // Soft horizontal separation between ships
          for (const other of this.shipEntities.values()) {
            if (other.id === sh.id) continue;
            const sep = this._v5.copy(sh.pos).sub(other.pos);
            if (Math.abs(sep.dot(up)) > 3.2) continue;
            sep.addScaledVector(up, -sep.dot(up));
            const dSq = sep.lengthSq();
            const minSep = 6.2;
            if (dSq < minSep * minSep && dSq > 1e-4) {
              const d = Math.sqrt(dSq);
              sep.multiplyScalar((minSep - d) / d);
              sh.pos.add(sep);
            }
          }

          // Clamp flush to whichever planet we're inside (no clipping underground!)
          const newUp = this._v1.copy(sh.pos).sub(shipCenter).normalize();
          const newGroundR =
            shipPlanet === 'ember'
              ? getPlanet2SurfaceRadius(newUp.x, newUp.y, newUp.z)
              : getPlanetSurfaceRadius(newUp.x, newUp.y, newUp.z);
          if (sh.pos.distanceTo(shipCenter) < newGroundR) {
            sh.pos.copy(shipCenter).addScaledVector(newUp, newGroundR);
            const newVRad = sh.vel.dot(newUp);
            if (newVRad < 0) {
              if (newVRad < -6.5) {
                this.audio.playLanding('wood', Math.abs(newVRad) * 0.75);
              }
              sh.vel.addScaledVector(newUp, -newVRad);
            }
          }
          // Smoothly align upright upon re-entering atmosphere so there's zero jarring snap
          const nextAlt = Math.max(0, sh.pos.distanceTo(shipCenter) - newGroundR);
          const targetQuat = this._q1;
          this.reorthogonalizeTangent(curShipFwd, newUp);
          this.buildOrientationFromUpForward(targetQuat, newUp, curShipFwd);
          const alignRate = nextAlt < 25 ? 14.0 : 3.6 + (1 - Math.min(1, nextAlt / shipGravMaxAlt)) * 6.5;
          sh.quat.slerp(targetQuat, 1 - Math.exp(-alignRate * dt));
          sh.invQuat.copy(sh.quat).invert();
          sh.isInSpace = false;
        }

        // Verify exact deep-space flag after movement update
        const postMainDir = this._shipTmpA.copy(sh.pos).normalize();
        const postMainAlt = sh.pos.length() - getPlanetSurfaceRadius(postMainDir.x, postMainDir.y, postMainDir.z);
        const postP2Dir = this._shipTmpB.copy(sh.pos).sub(this.planet2Center);
        const postP2Dist = postP2Dir.length();
        postP2Dir.multiplyScalar(1 / Math.max(1e-5, postP2Dist));
        const postP2Alt = postP2Dist - getPlanet2SurfaceRadius(postP2Dir.x, postP2Dir.y, postP2Dir.z);
        sh.isInSpace = postMainAlt >= SHIP_GRAVITY_MAX_ALT && postP2Alt >= PLANET2_SHIP_GRAVITY_MAX_ALT;

        // Broadcast authoritative driver flight state at ~22 Hz
        if (this.connected && nowMs - this.lastShipNetSendMs >= 45) {
          this.lastShipNetSendMs = nowMs;
          this.multiplayer.sendShipUpdate({
            shipId: sh.id,
            pos: { x: sh.pos.x, y: sh.pos.y, z: sh.pos.z },
            quat: { x: sh.quat.x, y: sh.quat.y, z: sh.quat.z, w: sh.quat.w },
            vel: { x: sh.vel.x, y: sh.vel.y, z: sh.vel.z },
            thrustUp: sh.thrustUp,
            thrustDown: sh.thrustDown,
            isInSpace: sh.isInSpace,
          });
        }
      } else {
        // Remote / unmanned ship: smooth dead-reckoning interpolation
        const alpha = 1 - Math.exp(-12 * dt);
        sh.pos.lerp(sh.targetPos, alpha);
        sh.quat.slerp(sh.targetQuat, alpha);
        sh.invQuat.copy(sh.quat).invert();
        forwardSpeedRatio = Math.min(1, sh.vel.length() / 28.0);
      }

      // Smooth visual hull banking & yoke turn animation
      const bankK = 1 - Math.exp(-9 * dt);
      sh.bankPitch = THREE.MathUtils.lerp(sh.bankPitch, steerPitchTarget, bankK);
      sh.bankRoll = THREE.MathUtils.lerp(sh.bankRoll, steerRollTarget, bankK);
      sh.yokeAngle = THREE.MathUtils.lerp(sh.yokeAngle, yokeTarget, bankK);
      sh.model.hullVisualGroup.rotation.x = sh.bankPitch;
      sh.model.hullVisualGroup.rotation.z = sh.bankRoll;
      sh.model.yokeMesh.rotation.z = sh.yokeAngle;

      // Update world-space transform
      sh.model.group.position.copy(sh.pos);
      sh.model.group.quaternion.copy(sh.quat);
      sh.model.group.updateMatrixWorld(true);

      // Thruster plumes (4 underside lift jets + 2 rear forward jets) — relative to the ship's own planet!
      const shPlanetNow = this.detectActivePlanet(sh.pos);
      const shCenterNow = shPlanetNow === 'ember' ? this.planet2Center : this._zeroVec;
      const upNow = this._v1.copy(sh.pos).sub(shCenterNow).normalize();
      const gR =
        shPlanetNow === 'ember'
          ? getPlanet2SurfaceRadius(upNow.x, upNow.y, upNow.z)
          : getPlanetSurfaceRadius(upNow.x, upNow.y, upNow.z);
      const altNow = Math.max(0, sh.pos.distanceTo(shCenterNow) - gR);
      const airborne = altNow > 0.25;
      const hoverScale = sh.thrustUp
        ? 1.15 + Math.sin(this.totalElapsed * 38 + sh.id) * 0.22
        : airborne && !sh.thrustDown
          ? 0.42 + Math.sin(this.totalElapsed * 24 + sh.id) * 0.1
          : 0;
      for (const pl of sh.model.hoverPlumes) {
        pl.visible = hoverScale > 0.05;
        if (pl.visible) pl.scale.set(0.95, hoverScale, 0.95);
      }
      const rearScale = forwardSpeedRatio > 0.08
        ? 0.35 + forwardSpeedRatio * 1.15 + Math.sin(this.totalElapsed * 42 + sh.id) * 0.14
        : 0;
      for (const pl of sh.model.rearPlumes) {
        pl.visible = rearScale > 0.08;
        if (pl.visible) pl.scale.set(0.9, rearScale, 0.9);
      }

      // World-space contact shadow decal right on the terrain below the ship
      const shadowVisible = altNow < 72;
      sh.model.groundShadow.visible = shadowVisible;
      if (shadowVisible) {
        const shMat = sh.model.groundShadow.material as THREE.MeshBasicMaterial;
        shMat.opacity = Math.max(0, 0.62 - altNow * 0.0085);
        sh.model.groundShadow.position.copy(shCenterNow).addScaledVector(upNow, gR + 0.08);
        sh.model.groundShadow.quaternion.copy(sh.quat);
        const sFactor = 1.0 + altNow * 0.015;
        sh.model.groundShadow.scale.set(sFactor, 1, sFactor);
      }

      // Carry unseated local cat seamlessly along with the deck as it flies, climbs & turns!
      if (
        this.standingOnShipId === sh.id &&
        !this.activeShipRide &&
        !this.activeSeesawRide &&
        !this.activeSwingRide &&
        !this.activeSlideRide &&
        !this.climbState
      ) {
        const deltaPosSq = sh.pos.distanceToSquared(sh.prevPos);
        if (deltaPosSq > 1e-8 || sh.quat.angleTo(sh.prevQuat) > 1e-5) {
          const deltaQ = this._q1.multiplyQuaternions(sh.quat, sh.invPrevQuat);
          this._v2.copy(this.playerPos).sub(sh.prevPos).applyQuaternion(deltaQ).add(sh.pos);
          this.playerPos.copy(this._v2);
          this.playerForward.applyQuaternion(deltaQ);
          this.camForwardBasis.applyQuaternion(deltaQ);
          if (sh.isInSpace) {
            this.playerUp.applyQuaternion(deltaQ).normalize();
          } else {
            this.playerUp.copy(this.playerPos).sub(shCenterNow).normalize();
          }
          this.reorthogonalizeTangent(this.playerForward, this.playerUp);
          this.reorthogonalizeTangent(this.camForwardBasis, this.playerUp);
          // Prevent slipping through the open deck during rapid climb/descent unless jumping
          const shipUpLocal = this._v3.copy(this.playerPos).sub(sh.pos).applyQuaternion(sh.invQuat);
          const relRadVel = this.playerVel.dot(this.playerUp) - sh.vel.dot(this.playerUp);
          if (
            Math.abs(shipUpLocal.x) <= SHIP_HULL_HALF_W - 0.14 &&
            Math.abs(shipUpLocal.z) <= SHIP_HULL_HALF_L - 0.16 &&
            shipUpLocal.y >= SHIP_DECK_Y - 0.30 &&
            shipUpLocal.y <= SHIP_DECK_Y + 0.18 &&
            relRadVel <= 1.2
          ) {
            shipUpLocal.y = SHIP_DECK_Y;
            this.playerPos.copy(shipUpLocal).applyQuaternion(sh.quat).add(sh.pos);
            if (!sh.isInSpace) {
              this.playerUp.copy(this.playerPos).sub(shCenterNow).normalize();
            }
          }
        }
      }
    }
  }

  private sampleSlideLut(
    lut: SlideLUT,
    distAlong: number,
    outPt: THREE.Vector3,
    outTan: THREE.Vector3,
    outUp: THREE.Vector3,
  ): void {
    const fIdx = THREE.MathUtils.clamp((distAlong / Math.max(1e-4, lut.length)) * lut.samples, 0, lut.samples);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(lut.samples, i0 + 1);
    const t = fIdx - i0;
    const b0 = i0 * 3;
    const b1 = i1 * 3;
    outPt.set(
      lut.pts[b0] + (lut.pts[b1] - lut.pts[b0]) * t,
      lut.pts[b0 + 1] + (lut.pts[b1 + 1] - lut.pts[b0 + 1]) * t,
      lut.pts[b0 + 2] + (lut.pts[b1 + 2] - lut.pts[b0 + 2]) * t,
    );
    outTan.set(
      lut.tans[b0] + (lut.tans[b1] - lut.tans[b0]) * t,
      lut.tans[b0 + 1] + (lut.tans[b1 + 1] - lut.tans[b0 + 1]) * t,
      lut.tans[b0 + 2] + (lut.tans[b1 + 2] - lut.tans[b0 + 2]) * t,
    ).normalize();
    outUp.set(
      lut.ups[b0] + (lut.ups[b1] - lut.ups[b0]) * t,
      lut.ups[b0 + 1] + (lut.ups[b1 + 1] - lut.ups[b0 + 1]) * t,
      lut.ups[b0 + 2] + (lut.ups[b1 + 2] - lut.ups[b0 + 2]) * t,
    ).normalize();
  }

  private stepActiveSlide(delta: number): void {
    const ride = this.activeSlideRide;
    if (!ride || !this.localRig) return;
    const tower = this.slideTowerEntities.find((t) => t.id === ride.towerId);
    if (!tower) {
      this.activeSlideRide = null;
      return;
    }
    const lut = tower.slideLuts[ride.slideIdx];
    const subSteps = 4;
    const subDt = delta / subSteps;
    const ptLocal = this._v2;
    const tangentLocal = this._v1;
    const upLocal = this._v4;

    for (let s = 0; s < subSteps; s++) {
      this.sampleSlideLut(lut, ride.distAlong, ptLocal, tangentLocal, upLocal);
      const slopeDrop = Math.max(0.0, -tangentLocal.y);
      const accel = slopeDrop * 24.5 + 2.4 - ride.speed * 0.24;
      ride.speed = Math.min(26.0, Math.max(4.2, ride.speed + accel * subDt));
      ride.distAlong += ride.speed * subDt;
      if (ride.distAlong >= lut.length) break;
    }

    if (ride.distAlong >= lut.length) {
      // Seamless glide off the bottom ramp onto the grass — zero pop, zero snag!
      this.sampleSlideLut(lut, lut.length, ptLocal, tangentLocal, upLocal);
      const exitWorld = ptLocal.applyQuaternion(tower.quat).add(tower.basePos);
      const exitDir = this._v3.copy(tangentLocal).applyQuaternion(tower.quat).normalize();
      this.playerPos.copy(exitWorld);
      this.playerUp.copy(this.playerPos).normalize();
      const gR = getPlanetSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
      this.playerPos.copy(this.playerUp).multiplyScalar(Math.max(gR, this.playerPos.length()));
      this.reorthogonalizeTangent(exitDir, this.playerUp);
      this.playerForward.copy(exitDir);
      this.playerVel.copy(exitDir).multiplyScalar(Math.min(13.5, ride.speed * 0.68));
      this.isGrounded = true;
      this.wasGroundedPrev = true;
      this.coyoteTimeLeft = 0;
      this.prevRadialForClimb = this.playerPos.length();
      this.activeSlideRide = null;
      this.slideHasQuat = false;
      this.slideBankRoll = 0;
      this.slideEntryBlend = 1;
      this.localRig.animState.landSquash = 0.24;
      this.audio.playLanding('grass', 3.2);
      this.emitHudSnapshot(true);
      return;
    }

    this.sampleSlideLut(lut, ride.distAlong, ptLocal, tangentLocal, upLocal);

    // Gentle dynamic banking roll into curved turns for liquid-smooth motion
    if (this.slideHasQuat) {
      const turnDot = THREE.MathUtils.clamp(
        this._v5.copy(this.slidePrevTan).cross(tangentLocal).y,
        -0.14,
        0.14,
      );
      const targetBank = THREE.MathUtils.clamp(turnDot * 12.0 * Math.min(1, ride.speed / 12), -0.28, 0.28);
      this.slideBankRoll = THREE.MathUtils.lerp(this.slideBankRoll, targetBank, 1 - Math.exp(-10 * delta));
    }
    this.slidePrevTan.copy(tangentLocal);

    // Seat cat cleanly inside the bottom surface of the fiberglass U-channel trough
    ptLocal.addScaledVector(upLocal, 0.14);

    const worldPos = ptLocal.applyQuaternion(tower.quat).add(tower.basePos);
    // Smooth entry ease-in so clicking "Deslizar" glides seamlessly onto the chute with zero teleport pop
    if (this.slideEntryBlend < 1) {
      this.slideEntryBlend = Math.min(1, this.slideEntryBlend + delta / 0.18);
      const ease = 1 - (1 - this.slideEntryBlend) * (1 - this.slideEntryBlend);
      worldPos.lerpVectors(this.slideEntryStartPos, worldPos, ease);
    }

    const worldForward = tangentLocal.applyQuaternion(tower.quat).normalize();
    const worldUp = upLocal.applyQuaternion(tower.quat).normalize();

    this.playerPos.copy(worldPos);
    this.playerUp.copy(this.playerPos).normalize();
    this.playerForward.copy(worldForward);
    this.reorthogonalizeTangent(this.playerForward, this.playerUp);
    this.playerVel.copy(worldForward).multiplyScalar(ride.speed);
    this.isGrounded = false;
    this.currentSurface = 'wood';

    this.buildOrientationFromUpForward(this._q1, worldUp, worldForward);
    if (Math.abs(this.slideBankRoll) > 0.002) {
      this._q2.setFromAxisAngle(worldForward, this.slideBankRoll);
      this._q1.premultiply(this._q2);
    }
    if (!this.slideHasQuat) {
      this.slideSmoothQuat.copy(this._q1);
      this.slideHasQuat = true;
    } else {
      this.slideSmoothQuat.slerp(this._q1, 1 - Math.exp(-24 * delta));
    }
    this.localRig.root.position.copy(this.playerPos);
    this.localRig.root.quaternion.copy(this.slideSmoothQuat);

    const gR = getPlanetSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
    const alt = Math.max(0, this.playerPos.length() - gR);
    const shMat = this.localRig.contactShadow.material as THREE.MeshBasicMaterial;
    shMat.opacity = Math.max(0.14, 0.66 - alt * 0.03);
    this.localRig.contactShadow.position.y = -alt + 0.05;

    updateCatAnimation(this.localRig, {
      delta,
      elapsed: this.totalElapsed,
      horizontalSpeed: ride.speed,
      verticalVel: 0,
      isGrounded: true,
      isRunning: false,
      isRagdoll: false,
      isSliding: true,
      emote: this.currentEmote,
      emoteTimeLeft: this.emoteTimeLeft,
      targetPitchSlope: 0,
      targetRollSlope: 0,
    });
  }

  private updateProximityPrompt(): void {
    // Update Playground proximity prompts even if holding an item (so players can play freely)
    let bestSeesaw: { id: number; side: 'A' | 'B' } | null = null;
    let bestSeesawDist = 6.6;
    if (!this.activeSeesawRide && !this.activeSwingRide && !this.activeSlideRide && !this.climbState && !this.isRagdoll) {
      for (const ss of this.seesawEntities.values()) {
        const dA = this.playerPos.distanceTo(ss.sideAWorld);
        const hasEmptyA = ss.state.seatsA.some((s) => s === null);
        if (hasEmptyA && dA < bestSeesawDist) {
          bestSeesawDist = dA;
          bestSeesaw = { id: ss.id, side: 'A' };
        }
        const dB = this.playerPos.distanceTo(ss.sideBWorld);
        const hasEmptyB = ss.state.seatsB.some((s) => s === null);
        if (hasEmptyB && dB < bestSeesawDist) {
          bestSeesawDist = dB;
          bestSeesaw = { id: ss.id, side: 'B' };
        }
      }
    }
    this.nearbySeesaw = bestSeesaw;

    let bestSwing: { id: number; availableLevels: Array<0 | 1 | 2> } | null = null;
    let bestSwingDist = 13.5;
    if (!this.activeSeesawRide && !this.activeSwingRide && !this.activeSlideRide && !this.climbState && !this.isRagdoll) {
      for (const sw of this.swingEntities.values()) {
        const d = this.playerPos.distanceTo(sw.basePos);
        if (d < bestSwingDist) {
          const availableLevels: Array<0 | 1 | 2> = [];
          for (const lvl of [0, 1, 2] as const) {
            const slice = sw.state.seats.slice(lvl * 3, lvl * 3 + 3);
            if (slice.some((seat) => seat === null)) {
              availableLevels.push(lvl);
            }
          }
          if (availableLevels.length > 0) {
            bestSwingDist = d;
            bestSwing = { id: sw.id, availableLevels };
          }
        }
      }
    }
    this.nearbySwing = bestSwing;

    let bestSlide: { towerId: number; slideIdx: 0 | 1; kind: 'curved' | 'straight' } | null = null;
    let bestSlideDist = 4.8;
    if (!this.activeSeesawRide && !this.activeSwingRide && !this.activeSlideRide && !this.climbState && !this.isRagdoll) {
      for (const st of this.slideTowerEntities) {
        for (const slideIdx of [0, 1] as const) {
          const d = this.playerPos.distanceTo(st.slideEntryWorld[slideIdx]);
          if (d < bestSlideDist) {
            bestSlideDist = d;
            bestSlide = {
              towerId: st.id,
              slideIdx,
              kind: st.model.slides[slideIdx].kind,
            };
          }
        }
      }
    }
    this.nearbySlide = bestSlide;

    // Check nearby open-top dark-pink hover-ships (STRICT seat exclusivity: ONLY empty seats appear!)
    let bestShip: PlaygroundUIState['nearbyShip'] = null;
    let bestShipDist = 9.5;
    if (
      !this.activeShipRide &&
      !this.activeSeesawRide &&
      !this.activeSwingRide &&
      !this.activeSlideRide &&
      !this.climbState &&
      !this.isRagdoll
    ) {
      const seatWorld = this._v5;
      for (const sh of this.shipEntities.values()) {
        const dShip = this.playerPos.distanceTo(sh.pos);
        if (dShip > bestShipDist) continue;

        let closestPassengerSeat: number | null = null;
        let closestPassDist = Infinity;
        let closestAnySeat: number | null = null;
        let closestAnyDist = Infinity;
        const freePassengerIndices: number[] = [];

        for (let i = 0; i < 6; i++) {
          if (sh.seats[i] !== null) continue; // Seat occupied — NEVER selectable!
          freePassengerIndices.push(i);
          seatWorld
            .set(SHIP_SEAT_LOCAL_COORDS[i].x, SHIP_SEAT_LOCAL_COORDS[i].y, SHIP_SEAT_LOCAL_COORDS[i].z)
            .applyQuaternion(sh.quat)
            .add(sh.pos);
          const ds = this.playerPos.distanceTo(seatWorld);
          if (ds < closestPassDist) {
            closestPassDist = ds;
            closestPassengerSeat = i;
          }
          if (ds < closestAnyDist) {
            closestAnyDist = ds;
            closestAnySeat = i;
          }
        }
        const driverAvailable = sh.seats[6] === null;
        if (driverAvailable) {
          seatWorld
            .set(SHIP_SEAT_LOCAL_COORDS[6].x, SHIP_SEAT_LOCAL_COORDS[6].y, SHIP_SEAT_LOCAL_COORDS[6].z)
            .applyQuaternion(sh.quat)
            .add(sh.pos);
          const dd = this.playerPos.distanceTo(seatWorld);
          if (dd < closestAnyDist) {
            closestAnyDist = dd;
            closestAnySeat = 6;
          }
        }
        // If ALL 7 seats are taken, NO button appears at all!
        if (freePassengerIndices.length === 0 && !driverAvailable) continue;

        const availableSeats: NonNullable<PlaygroundUIState['nearbyShip']>['availableSeats'] = [];
        for (const idx of freePassengerIndices) {
          availableSeats.push({
            seatIdx: idx,
            isDriver: false,
            isClosest: idx === closestAnySeat,
            label: 'Subir',
          });
        }
        if (driverAvailable) {
          availableSeats.push({
            seatIdx: 6,
            isDriver: true,
            isClosest: closestAnySeat === 6,
            label: 'Conducir',
          });
        }

        bestShipDist = dShip;
        bestShip = { id: sh.id, closestPassengerSeat, driverAvailable, availableSeats };
      }
    }
    this.nearbyShip = bestShip;
    const shipSig = bestShip
      ? `${bestShip.id}:${bestShip.availableSeats.map((s) => `${s.seatIdx}${s.isClosest ? '*' : ''}`).join(',')}`
      : '';
    if (shipSig !== this.lastNearbyShipSig) {
      this.lastNearbyShipSig = shipSig;
      this.emitHudSnapshot(true);
    }

    // Track whether cat is inside any house (for audio muffling & interior camera) + door/latch/key buttons
    let indoorId: number | null = null;
    let nextHouseUI: HouseUIState | null = null;
    const canInteractHouses =
      !this.climbState &&
      !this.isRagdoll &&
      !this.activeShipRide &&
      !this.activeSeesawRide &&
      !this.activeSwingRide &&
      !this.activeSlideRide;

    if (this.activePlanet === 'main' && this.houseEntities.size > 0) {
      const lPt = this._houseTmpA;
      let bestDoorDist = Infinity;
      for (const h of this.houseEntities.values()) {
        if (this.playerUp.dot(h.dir) < 0.96) continue;
        lPt.copy(this.playerPos).sub(h.basePos).applyQuaternion(h.invQuat);
        const inside =
          Math.abs(lPt.x) < HOUSE_INNER_HALF_W + 0.05 &&
          Math.abs(lPt.z) < HOUSE_INNER_HALF_D + 0.05 &&
          lPt.y >= HOUSE_FLOOR_Y - 0.35 &&
          lPt.y <= HOUSE_CEIL_Y + 0.05;
        if (inside) indoorId = h.data.id;

        if (!canInteractHouses) continue;
        if (Math.abs(lPt.x) > HOUSE_HALF_W + 3.8 || Math.abs(lPt.z) > HOUSE_HALF_D + 3.8) continue;

        const dFront = Math.hypot(lPt.x - HOUSE_FRONT_DOOR_X, lPt.z - HOUSE_FRONT_DOOR_Z);
        const dLeft = Math.hypot(lPt.x - HOUSE_LEFT_DOOR_X, lPt.z - HOUSE_PART_Z);
        const dRight = Math.hypot(lPt.x - HOUSE_RIGHT_DOOR_X, lPt.z - HOUSE_PART_Z);
        const dKey = Math.hypot(lPt.x - HOUSE_KEY_HOOK_LOCAL.x, lPt.z - HOUSE_KEY_HOOK_LOCAL.z);

        const ownsKey = this.connected
          ? h.state.keyOwnerId === this.multiplayer.playerId
          : this.ownedHouseKeys.has(h.data.id);
        const keyTakenByOther = Boolean(h.state.keyOwnerId && h.state.keyOwnerId !== this.multiplayer.playerId);
        let nearDoor: HouseUIState['nearDoor'] = null;
        let doorMetric = Infinity;

        if (dFront < 3.4) {
          doorMetric = dFront;
          const isOpen = h.state.frontOpen;
          const isLocked = h.state.frontLocked;
          // If locked, ONLY the exact holder of THIS house's key can open/unlock (inside OR outside!)
          const canToggle = !isLocked || ownsKey;
          const actionLabel = !canToggle ? 'Con seguro' : isOpen ? 'Cerrar' : 'Abrir';
          nearDoor = { door: 'front', isOpen, isLocked, canToggle, actionLabel };
        }
        if (dLeft < 3.1 && dLeft < doorMetric) {
          doorMetric = dLeft;
          nearDoor = {
            door: 'left',
            isOpen: h.state.roomLeftOpen,
            isLocked: false,
            canToggle: true,
            actionLabel: h.state.roomLeftOpen ? 'Cerrar' : 'Abrir',
          };
        }
        if (dRight < 3.1 && dRight < doorMetric) {
          doorMetric = dRight;
          nearDoor = {
            door: 'right',
            isOpen: h.state.roomRightOpen,
            isLocked: false,
            canToggle: true,
            actionLabel: h.state.roomRightOpen ? 'Cerrar' : 'Abrir',
          };
        }

        // STRICT RULE: ONLY the exact player holding THIS house's key can lock or unlock (inside OR outside!)
        const canToggleLock = ownsKey && dFront < 3.6;
        const nearKeyHook = inside && dKey < 3.1;

        if ((nearDoor || canToggleLock || nearKeyHook) && Math.min(doorMetric, dKey) < bestDoorDist) {
          bestDoorDist = Math.min(doorMetric, dKey);
          nextHouseUI = {
            houseId: h.data.id,
            houseName: h.data.name,
            keyName: h.data.keyName,
            isInside: inside,
            ownsKey,
            keyTakenByOther,
            nearDoor,
            canToggleLock,
            frontLocked: h.state.frontLocked,
            nearKeyHook,
          };
        }
      }
    }

    this.currentIndoorHouseId = indoorId;
    this.houseUI = nextHouseUI;
    const houseSig = nextHouseUI
      ? `${nextHouseUI.houseId}|${nextHouseUI.isInside ? 1 : 0}|${nextHouseUI.ownsKey ? 1 : 0}|${nextHouseUI.keyTakenByOther ? 1 : 0}|${nextHouseUI.nearDoor ? `${nextHouseUI.nearDoor.door}:${nextHouseUI.nearDoor.actionLabel}` : ''}|${nextHouseUI.canToggleLock ? (nextHouseUI.frontLocked ? 'L1' : 'L0') : ''}|${nextHouseUI.nearKeyHook ? 1 : 0}`
      : '';
    if (houseSig !== this.lastHouseUISig) {
      this.lastHouseUISig = houseSig;
      this.emitHudSnapshot(true);
    }

    if (
      this.heldItem ||
      this.climbState ||
      this.isRagdoll ||
      this.activeShipRide ||
      this.activeSeesawRide ||
      this.activeSwingRide ||
      this.activeSlideRide
    ) {
      this.interactPrompt = null;
      return;
    }

    let bestPrompt: InteractPrompt | null = null;
    let bestDist = Infinity;
    const now = Date.now() + this.serverTimeOffsetMs;

    // 1. Check nearby persistent dropped items on ground
    for (const [id, ent] of this.droppedWorldItems) {
      const d = this.playerPos.distanceTo(ent.group.position);
      if (d < 3.4 && d < bestDist) {
        bestDist = d;
        bestPrompt = {
          kind: 'dropped_item',
          label: 'Recoger',
          itemName: ent.data.itemType === 'potato' ? 'Papa' : FRUIT_NAMES[ent.data.fruitKind || 'peach'],
          targetId: id,
        };
      }
    }

    // 2. Check nearby ripe potato plants (dormant in deep winter)
    if (this.lastTelemetry.potatoesActive) {
      for (const pp of this.potatoPlants) {
        if (pp.readyAtMs > now) continue;
        const dot = this.playerUp.dot(pp.dir);
        if (dot < 0.996) continue;
        const arc = Math.acos(Math.min(1, dot)) * PLANET_RADIUS;
        if (arc < 3.5 && arc < bestDist) {
          bestDist = arc;
          bestPrompt = {
            kind: 'potato_plant',
            label: 'Recoger',
            itemName: 'Papa',
            targetId: pp.id,
          };
        }
      }
    }

    // 3. Check nearby fruit-bearing trees
    for (const tr of this.treeColliders) {
      if (tr.fruitReadyAtMs > now) continue;
      const dot = this.playerUp.dot(tr.dir);
      if (dot < 0.995) continue;
      const arc = Math.acos(Math.min(1, dot)) * PLANET_RADIUS;
      if (arc < tr.trunkRadius + 4.4 && arc < bestDist) {
        bestDist = arc;
        bestPrompt = {
          kind: 'tree_fruit',
          label: 'Quitar',
          itemName: FRUIT_NAMES[tr.fruitKind],
          targetId: tr.id,
        };
      }
    }

    this.interactPrompt = bestPrompt;
  }

  private stepYarnBalls(delta: number): void {
    const localColR = this.localRig ? this.localRig.collider.bodyRadius : 0.45;
    for (const yb of this.yarnEntities.values()) {
      const up = this._v1.copy(yb.pos).normalize();

      // Local cat pushes yarn ball using real mesh radius
      const diff = this._v2.copy(yb.pos).sub(this.playerPos);
      const minSep = yb.radius + localColR + 0.12;
      if (diff.lengthSq() < minSep * minSep && diff.lengthSq() > 1e-4) {
        const dist = Math.sqrt(diff.lengthSq());
        const pushDir = diff.multiplyScalar(1 / dist);
        // Remove radial push so ball rolls along planet surface
        pushDir.addScaledVector(up, -pushDir.dot(up)).normalize();
        const impulse = Math.max(3.5, this.playerVel.length() * 1.15);
        yb.vel.addScaledVector(pushDir, impulse * 0.42);
        yb.pos.addScaledVector(pushDir, (minSep - dist) * 0.55);
        yb.dirtyTimer = 0.25;
      }

      // Gravity + surface roll
      let radVel = yb.vel.dot(up);
      const tanVel = this._v3.copy(yb.vel).addScaledVector(up, -radVel);
      radVel -= GRAVITY_ACCEL * delta;

      // Apply subtle rolling friction
      const dampFactor = Math.exp(-1.55 * delta);
      tanVel.multiplyScalar(dampFactor);

      yb.vel.copy(tanVel).addScaledVector(up, radVel);
      yb.pos.addScaledVector(yb.vel, delta);

      // Keep yarn ball resting flush on terrain or bouncing physically on trampolines!
      up.copy(yb.pos).normalize();
      const surfSample = this.sampleGroundAt(up, yb.pos.length());
      const surfR = surfSample.radius + yb.radius;
      if (yb.pos.length() <= surfR) {
        yb.pos.copy(up).multiplyScalar(surfR);
        if (surfSample.surface === 'trampoline' && Math.abs(radVel) > 1.2) {
          radVel = Math.max(7.2, Math.abs(radVel) * 0.88);
          yb.vel.copy(tanVel).addScaledVector(up, radVel);
          yb.dirtyTimer = 0.25;
          for (const tr of this.trampolineColliders) {
            if (up.dot(tr.dir) >= 0.996) {
              tr.deflection = Math.min(0.26, tr.deflection + 0.09);
              tr.deflectionVel = Math.max(tr.deflectionVel, 0.7);
              break;
            }
          }
        } else {
          radVel = 0;
          yb.vel.copy(tanVel);
        }
      }

      // Realistic rolling rotation axis = up x tangentVelocity
      const speed = tanVel.length();
      if (speed > 0.05) {
        const rollAxis = this._v4.crossVectors(up, tanVel).normalize();
        const rollAngle = (speed * delta) / yb.radius;
        this._q1.setFromAxisAngle(rollAxis, rollAngle);
        yb.quat.premultiply(this._q1).normalize();
      }

      yb.mesh.position.copy(yb.pos);
      yb.mesh.quaternion.copy(yb.quat);

      const gR = surfR - yb.radius;
      yb.shadow.position.copy(up).multiplyScalar(gR + 0.05);
      yb.shadow.quaternion.setFromUnitVectors(this._worldUpConst, up);

      // Broadcast pushed yarn ball to all players in the single server
      if (yb.dirtyTimer > 0) {
        yb.dirtyTimer -= delta;
        if (yb.dirtyTimer <= 0 || speed > 0.4) {
          this.multiplayer.sendYarnPush(
            yb.id,
            { x: yb.pos.x, y: yb.pos.y, z: yb.pos.z },
            { x: yb.vel.x, y: yb.vel.y, z: yb.vel.z },
            { x: yb.quat.x, y: yb.quat.y, z: yb.quat.z, w: yb.quat.w },
          );
        }
      }
    }
  }

  private stepRemotePlayers(delta: number): void {
    const nowPerf = performance.now();
    for (const rp of this.remotePlayers.values()) {
      // Smooth dead-reckoning capped at 180ms projected cleanly onto the curved planet sphere
      const dtSinceMsg = Math.min(0.18, (nowPerf - rp.lastServerTime) / 1000);
      const predicted = this._v1.copy(rp.targetPos).addScaledVector(rp.vel, dtSinceMsg * 0.72);
      const snapDist = rp.currentPos.distanceTo(rp.targetPos);

      if (snapDist > 12) {
        // Snap instantly after teleport / reconnect so players never drift slowly across planet
        rp.currentPos.copy(rp.targetPos);
        rp.currentQuat.copy(rp.targetQuat);
      } else {
        const lerpAlpha = 1 - Math.exp(-16 * delta);
        rp.currentPos.lerp(predicted, lerpAlpha);
        rp.currentQuat.slerp(rp.targetQuat, lerpAlpha);
      }

      // Lock remote players riding in any hover-ship, swing, or Solis unicorn cleanly onto their exact seat anchor!
      let seatedInShipAnchor: THREE.Object3D | null = null;
      let seatedInSwingAnchor: THREE.Object3D | null = null;
      let seatedOnUnicornAnchor: THREE.Object3D | null = null;
      let remoteSwingAng: number | undefined;
      let remoteSwingVel: number | undefined;
      for (const sh of this.shipEntities.values()) {
        const sIdx = sh.seats.indexOf(rp.playerId);
        if (sIdx !== -1) {
          seatedInShipAnchor = sh.model.seatAnchors[sIdx];
          break;
        }
      }
      if (!seatedInShipAnchor) {
        for (const sw of this.swingEntities.values()) {
          const sIdx = sw.state.seats.indexOf(rp.playerId);
          if (sIdx !== -1) {
            seatedInSwingAnchor = sw.model.seatAnchors[sIdx];
            remoteSwingAng = sw.displayAngles[sIdx];
            remoteSwingVel = sw.displayAngVels[sIdx];
            break;
          }
        }
      }
      if (!seatedInShipAnchor && !seatedInSwingAnchor) {
        for (const u of this.unicornEntities.values()) {
          if (u.state.riderId === rp.playerId) {
            seatedOnUnicornAnchor = u.rig.saddleAnchor;
            break;
          }
        }
      }

      if (seatedInShipAnchor) {
        seatedInShipAnchor.getWorldPosition(rp.currentPos);
        seatedInShipAnchor.getWorldQuaternion(rp.currentQuat);
        rp.isSitting = true;
      } else if (seatedInSwingAnchor) {
        seatedInSwingAnchor.getWorldPosition(rp.currentPos);
        seatedInSwingAnchor.getWorldQuaternion(rp.currentQuat);
        rp.isSitting = true;
      } else if (seatedOnUnicornAnchor) {
        seatedOnUnicornAnchor.getWorldPosition(rp.currentPos);
        seatedOnUnicornAnchor.getWorldQuaternion(rp.currentQuat);
        rp.isSitting = true;
      } else {
        const up = this._v2.copy(rp.currentPos).normalize();
        const groundR = getPlanetSurfaceRadius(up.x, up.y, up.z);
        if (!rp.isClimbingTree && !rp.isSitting && !rp.isSliding && rp.currentPos.length() < groundR) {
          rp.currentPos.copy(up).multiplyScalar(groundR);
        }
      }

      rp.rig.root.position.copy(rp.currentPos);
      rp.rig.root.quaternion.copy(rp.currentQuat);

      const up = this._v2.copy(rp.currentPos).normalize();
      const groundR = getPlanetSurfaceRadius(up.x, up.y, up.z);
      const alt = Math.max(0, rp.currentPos.length() - groundR);
      const shMat = rp.rig.contactShadow.material as THREE.MeshBasicMaterial;
      shMat.opacity = seatedInShipAnchor ? 0.2 : Math.max(0.14, 0.70 - alt * (seatedInSwingAnchor ? 0.025 : 0.05));
      rp.rig.contactShadow.position.y = seatedInShipAnchor ? -0.34 : -alt + 0.05;

      const radVel = rp.vel.dot(up);
      if (rp.isClimbingTree) rp.climbPhase += delta * 12.5;

      updateCatAnimation(rp.rig, {
        delta,
        elapsed: this.totalElapsed,
        horizontalSpeed: rp.speed,
        verticalVel: radVel,
        isGrounded: rp.isGrounded || rp.isSitting || rp.isSliding,
        isRunning: rp.isRunning,
        isRagdoll: rp.isRagdoll,
        isFainted: rp.isFainted,
        isClimbingTree: rp.isClimbingTree,
        isSitting: rp.isSitting,
        isSliding: rp.isSliding,
        swingAngle: remoteSwingAng,
        swingVel: remoteSwingVel,
        climbPhase: rp.climbPhase,
        climbDir: 1,
        emote: rp.emote,
        emoteTimeLeft: rp.emoteTimeLeft,
        targetPitchSlope: rp.isClimbingTree ? -1.32 : 0,
        targetRollSlope: 0,
      });
    }
  }

  private stepCamera(delta: number): void {
    // Apply smoothed mouse/touch drag rotation so camera orbiting feels silky on any refresh rate
    // Allow full up/down pitching in deep-space ship flight to aim directly at Solis or Planeta Gatuno
    const activeShipEnt = this.activeShipRide ? this.shipEntities.get(this.activeShipRide.id) : null;
    const isSpaceShip = Boolean(activeShipEnt && activeShipEnt.isInSpace);
    const minPitch = isSpaceShip ? -1.22 : 0.08;
    const maxPitch = isSpaceShip ? 1.22 : 1.25;
    if (Math.abs(this.pendingCamYaw) > 1e-5 || Math.abs(this.pendingCamPitch) > 1e-5) {
      const dragBlend = 1 - Math.exp(-26 * delta);
      const yawStep = this.pendingCamYaw * dragBlend;
      const pitchStep = this.pendingCamPitch * dragBlend;
      this.pendingCamYaw -= yawStep;
      this.pendingCamPitch -= pitchStep;
      this._q1.setFromAxisAngle(this.playerUp, yawStep);
      this.camForwardBasis.applyQuaternion(this._q1);
      this.reorthogonalizeTangent(this.camForwardBasis, this.playerUp);
      this.camPitch = Math.max(minPitch, Math.min(maxPitch, this.camPitch + pitchStep));
    } else if (!isSpaceShip && this.camPitch < 0.08) {
      this.camPitch = THREE.MathUtils.lerp(this.camPitch, 0.08, 1 - Math.exp(-6 * delta));
    }

    const up = this.playerUp;
    // Steady, dizziness-free anchor point on swings & seesaws (follows rest center, gently hints motion)
    const focusPos = this.swingPivotWorldTmp.copy(this.playerPos);
    let desiredDist = this.activeShipRide ? Math.max(this.camDist, 14.5) : this.camDist;
    let posLambda = 13;
    let lookLambda = 18;
    let targetFov = 58;

    if (this.activeSwingRide) {
      const sw = this.swingEntities.get(this.activeSwingRide.id);
      let swSpeed = 0;
      if (sw) {
        const gIdx = this.activeSwingRide.level * 3 + this.activeSwingRide.seatIdx;
        swSpeed = Math.abs(sw.displayAngVels[gIdx] ?? 0);
        const pivot = sw.model.pivots[gIdx];
        if (pivot) {
          // Track the cat directly (82%) with a whisper of exact rest-seat stability (4.57m below pivot)
          pivot.getWorldPosition(focusPos);
          focusPos.addScaledVector(up, -4.57);
          focusPos.lerp(this.playerPos, 0.82);
        }
      }
      desiredDist = Math.max(this.camDist, 10.8);
      posLambda = 16.0;
      lookLambda = 21.0;
      targetFov = 58 + Math.min(7.5, swSpeed * 1.55);
    } else if (this.activeSeesawRide) {
      const ss = this.seesawEntities.get(this.activeSeesawRide.id);
      if (ss) {
        // Gently soften vertical seesaw bob so the horizon stays calm & comfortable
        focusPos.copy(ss.basePos).addScaledVector(up, 1.2).lerp(this.playerPos, 0.48);
      }
      desiredDist = Math.max(this.camDist, 10.6);
      posLambda = 8.5;
      lookLambda = 11.0;
    } else if (this.activeShipRide) {
      const sh = this.shipEntities.get(this.activeShipRide.id);
      if (sh) targetFov = 58 + Math.min(9, sh.vel.length() * 0.24);
    } else if (this.activeSlideRide) {
      targetFov = 58 + Math.min(7, this.activeSlideRide.speed * 0.24);
      posLambda = 18.0;
      lookLambda = 24.0;
    } else if (this.activeUnicornRideId) {
      desiredDist = Math.max(this.camDist, 10.6);
      posLambda = 15.0;
      lookLambda = 20.0;
      targetFov = 58 + Math.min(8, this.unicornRideSpeed * 0.55);
    }

    const horizDist = Math.cos(this.camPitch) * desiredDist;
    const vertDist = Math.sin(this.camPitch) * desiredDist;

    const targetCamPos = this._v1
      .copy(focusPos)
      .addScaledVector(up, vertDist + (this.activeShipRide ? 2.4 : this.activeUnicornRideId ? 2.2 : 1.45))
      .addScaledVector(this.camForwardBasis, -horizDist);

    // Prevent camera from clipping below curved active planet hills!
    const camCenter = this.getActiveCenter(this._v4);
    const camDir = this._v2.copy(targetCamPos).sub(camCenter).normalize();
    const minCamR = this.getActiveSurfaceRadius(camDir.x, camDir.y, camDir.z) + 1.15;
    if (targetCamPos.distanceTo(camCenter) < minCamR) {
      targetCamPos.copy(camCenter).addScaledVector(camDir, minCamR);
    }

    // Interior house camera raycast: stays smoothly inside solid walls/ceiling & ONLY looks outside
    // when angled cleanly through a real window cutout or an open doorway!
    if (this.currentIndoorHouseId !== null && !this.activeShipRide) {
      const h = this.houseEntities.get(this.currentIndoorHouseId);
      if (h) {
        const fLocal = this._houseTmpA.copy(focusPos).addScaledVector(up, 1.25).sub(h.basePos).applyQuaternion(h.invQuat);
        const tLocal = this._houseTmpB.copy(targetCamPos).sub(h.basePos).applyQuaternion(h.invQuat);
        const activeBoxes: HouseWallBox[] = [
          ...h.model.wallBoxes,
          // Floor and flat ceiling slabs block rays from going through floor/roof while keeping windows open
          { minX: -HOUSE_HALF_W - 0.15, maxX: HOUSE_HALF_W + 0.15, minY: HOUSE_CEIL_Y, maxY: HOUSE_CEIL_Y + 0.35, minZ: -HOUSE_HALF_D - 0.15, maxZ: HOUSE_HALF_D + 0.15 },
          { minX: -HOUSE_HALF_W - 0.15, maxX: HOUSE_HALF_W + 0.15, minY: -0.6, maxY: HOUSE_FLOOR_Y, minZ: -HOUSE_HALF_D - 0.15, maxZ: HOUSE_HALF_D + 0.15 },
        ];
        if (!h.state.frontOpen) activeBoxes.push(h.model.frontDoorBox);
        if (!h.state.roomLeftOpen) activeBoxes.push(h.model.leftDoorBox);
        if (!h.state.roomRightOpen) activeBoxes.push(h.model.rightDoorBox);

        const hitT = raycastHouseWallBoxes(
          fLocal.x, fLocal.y, fLocal.z,
          tLocal.x, tLocal.y, tLocal.z,
          activeBoxes,
        );
        if (hitT !== null) {
          const safeT = Math.max(0.08, hitT * 0.90);
          tLocal.lerpVectors(fLocal, tLocal, safeT);
          tLocal.y = THREE.MathUtils.clamp(tLocal.y, HOUSE_FLOOR_Y + 0.38, HOUSE_CEIL_Y - 0.25);
          targetCamPos.copy(tLocal).applyQuaternion(h.quat).add(h.basePos);
        }
        posLambda = Math.max(posLambda, 24);
      }
    }

    const camAlpha = 1 - Math.exp(-posLambda * delta);
    this.camCurrentPos.lerp(targetCamPos, camAlpha);

    const lookTarget = this._v3
      .copy(focusPos)
      .addScaledVector(up, this.activeShipRide ? 1.6 : 1.25);
    this.camLookTarget.lerp(lookTarget, 1 - Math.exp(-lookLambda * delta));

    const nextFov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-5.5 * delta));
    if (Math.abs(nextFov - this.camera.fov) > 0.04) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Smooth camera up vector aligned with spherical gravity so horizon ALWAYS feels level!
    this.camera.up.lerp(up, 1 - Math.exp(-11 * delta)).normalize();
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camLookTarget);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 0);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 2);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 0);
      }
    };
    this.frameId = window.setTimeout(poll, 2);
  }

  private readonly tick = (): void => {
    if (this.disposed) return;

    const frameNowMs = performance.now();
    const rawDelta =
      this.lastTickNowMs > 0
        ? Math.min(0.05, Math.max(0.001, (frameNowMs - this.lastTickNowMs) * 0.001))
        : 1 / 60;
    this.lastTickNowMs = frameNowMs;
    const delta = rawDelta;
    this.totalElapsed += rawDelta;

    // 1. Physics & character updates (playground & ships first so seat anchors and deck carrying are fresh!)
    this.stepPlaygroundVisuals(delta);
    this.stepShips(delta);
    this.stepTrampolines(delta);
    // Adaptive substepping keeps movement, jumps & planet collisions equally silky at 30/60/120/144/240 Hz!
    const isSeatedRigid = Boolean(this.activeSeesawRide || this.activeSwingRide || this.activeShipRide || this.activeSlideRide || this.activeUnicornRideId);
    const physSteps = isSeatedRigid ? 1 : delta > 0.020 ? Math.min(3, Math.ceil(delta / (1 / 60))) : 1;
    const physDt = delta / physSteps;
    for (let p = 0; p < physSteps; p++) {
      this.stepLocalPhysics(physDt);
    }
    if (!isSeatedRigid) {
      this.updateProximityPrompt();
    }
    this.stepYarnBalls(delta);
    this.stepRemotePlayers(delta);
    this.stepUnicorns(delta);
    this.stepCamera(delta);
    this.emitShipSeatScreenPrompts();

    // 2. Shared planet sky, heliocentric orbit, axial day/night, night-side Moon & second giant planet Solis
    const targetIndoor = this.currentIndoorHouseId !== null ? 1 : 0;
    this.indoorAudioFactor += (targetIndoor - this.indoorAudioFactor) * (1 - Math.exp(-5.0 * delta));
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.34, 0.14, this.indoorAudioFactor);

    const worldElapsedSec = this.getSharedWorldElapsedSec();
    this.syncActivePlanet(true);
    this.lastTelemetry = this.sky.update(
      worldElapsedSec,
      this.playerPos,
      this.playerUp,
      this.scene,
      delta,
      this.activePlanet,
      this.indoorAudioFactor,
    );
    this.updateSecondPlanetVisuals(worldElapsedSec, delta);
    this.updateSeasonalTerrainColors(this.lastTelemetry);
    this.updateSeasonalTreesAndPotatoes(this.lastTelemetry);
    this.updateSeasonalWeatherEffects(delta, this.lastTelemetry);

    // 3. Ambient wind / winter rain / birds / crickets (muffled softly inside any house!)
    this.audio.updateAmbience(
      this.totalElapsed,
      this.lastTelemetry.sunAltitude,
      this.lastTelemetry.cloudDensityAtSun,
      this.lastTelemetry.rainFactor,
      this.lastTelemetry.windFactor,
      this.activePlanet === 'ember',
      this.indoorAudioFactor,
    );

    // 4. Real-time multiplayer sync (~30Hz while active, gentle heartbeat when idle)
    const nowMs = performance.now();
    const isRidingPlayground = Boolean(
      this.activeSeesawRide || this.activeSwingRide || this.activeSlideRide || this.activeShipRide || this.activeUnicornRideId,
    );
    const isActiveMove = this.playerVel.lengthSq() > 0.04 || Boolean(this.climbState) || isRidingPlayground || !this.isGrounded;
    const sendIntervalMs = isActiveMove ? 33 : 140;
    if (this.connected && this.localRig && nowMs - this.lastNetSendMs >= sendIntervalMs) {
      this.lastNetSendMs = nowMs;
      const q = this.localRig.root.quaternion;
      this.multiplayer.sendMove({
        pos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
        quat: { x: q.x, y: q.y, z: q.z, w: q.w },
        vel: { x: this.playerVel.x, y: this.playerVel.y, z: this.playerVel.z },
        speed: this.playerVel.length(),
        isGrounded: this.isGrounded,
        isRunning: this.isRunning,
        isRagdoll: this.isRagdoll,
        isClimbingTree: Boolean(this.climbState),
        isFainted: this.faintTimeLeft > 0,
        isSitting: Boolean(this.activeSeesawRide || this.activeSwingRide || this.activeShipRide || this.activeUnicornRideId),
        isSliding: Boolean(this.activeSlideRide),
        emote: this.currentEmote,
        emoteTimeLeft: this.emoteTimeLeft,
        surface: this.currentSurface,
      });
    }

    // Periodic roster reconciliation (~6s) so every connected cat stays visible & count stays exact
    if (this.connected && nowMs - this.lastPeriodicRosterMs > 6000) {
      this.lastPeriodicRosterMs = nowMs;
      this.multiplayer.requestRoster();
    }

    // Periodic regrowth & baby growth scale checks (~once per second)
    const nowRealMs = Date.now() + this.serverTimeOffsetMs;
    if (nowRealMs - this.lastGrowthCheckMs > 1000) {
      this.lastGrowthCheckMs = nowRealMs;
      for (const tr of this.treeColliders) {
        const ready = tr.fruitReadyAtMs <= nowRealMs;
        if (ready && !tr.fruitGroup.visible) {
          tr.summerFruitGroup.visible = !this.lastTelemetry.useWinterCitrus;
          tr.winterFruitGroup.visible = this.lastTelemetry.useWinterCitrus;
        }
      }
      for (const pp of this.potatoPlants) {
        if (!pp.tuberGroup.visible && pp.readyAtMs <= nowRealMs) pp.tuberGroup.visible = true;
      }
      if (this.localRig) {
        this.localRig.animState.growthScale = computeCatGrowthScale(
          this.localRig.dna.bornAt,
          this.localRig.dna.isBabyStart,
          nowRealMs,
          this.selfStats.strength,
        );
      }
      for (const rp of this.remotePlayers.values()) {
        rp.rig.animState.growthScale = computeCatGrowthScale(
          rp.rig.dna.bornAt,
          rp.rig.dna.isBabyStart,
          nowRealMs,
          rp.stats?.strength || 0,
        );
      }
    }

    // Periodic stats sync to persistent server + local backup (~5s when changed)
    if (this.statsDirty && nowMs - this.lastStatsSyncMs > 5000) {
      this.lastStatsSyncMs = nowMs;
      this.statsDirty = false;
      saveStatsBackup(this.multiplayer.playerId, this.selfStats);
      if (this.connected) {
        this.multiplayer.syncStats(this.selfStats);
      }
    }

    // Periodic local persistence & autosave timestamp refresh
    if (nowMs - this.lastLocalSaveMs > 10000) {
      this.lastLocalSaveMs = nowMs;
      this.persistLocalRecord();
    }
    if (this.connected && nowMs - this.lastAutoSaveMs > 12000) {
      this.lastAutoSaveMs = nowMs;
      this.lastSavedAt = Date.now();
    }

    // Throttled HUD snapshot updates (every ~350ms so React never janks the 3D canvas)
    if (nowMs - this.lastHudEmitMs > 350) {
      this.emitHudSnapshot(false);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private emitHudSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmitMs < 200) return;
    this.lastHudEmitMs = now;

    const serverNow = Date.now() + this.serverTimeOffsetMs;
    const growthScale = this.localRig ? this.localRig.animState.growthScale : 1.0;

    let ridingSeesaw: PlaygroundUIState['ridingSeesaw'] = null;
    if (this.activeSeesawRide) {
      const ent = this.seesawEntities.get(this.activeSeesawRide.id);
      if (ent) {
        const countA = ent.state.seatsA.filter(Boolean).length;
        const countB = ent.state.seatsB.filter(Boolean).length;
        const myCount = this.activeSeesawRide.side === 'A' ? countA : countB;
        const otherCount = this.activeSeesawRide.side === 'A' ? countB : countA;
        let statusMessage: string | null = null;
        if (myCount === 1 && otherCount === 0) {
          statusMessage = 'Se necesitan al menos 2 jugadores para funcionar';
        } else if (myCount === 2 && otherCount === 0) {
          statusMessage = 'Se necesitan 2 jugadores en el otro extremo para funcionar';
        } else if (myCount === 3 && otherCount === 0) {
          statusMessage = 'Se necesitan 3 jugadores en el otro extremo para funcionar';
        }
        ridingSeesaw = {
          id: this.activeSeesawRide.id,
          side: this.activeSeesawRide.side,
          seatIdx: this.activeSeesawRide.seatIdx,
          countA,
          countB,
          statusMessage,
          isBalanced: countA === countB && countA > 0,
        };
      }
    }

    let ridingShip: PlaygroundUIState['ridingShip'] = null;
    if (this.activeShipRide) {
      const ent = this.shipEntities.get(this.activeShipRide.id);
      if (ent) {
        const shPlanet = this.detectActivePlanet(ent.pos);
        const shCenter = shPlanet === 'ember' ? this.planet2Center : this._zeroVec;
        const up = this._v1.copy(ent.pos).sub(shCenter).normalize();
        const gR =
          shPlanet === 'ember'
            ? getPlanet2SurfaceRadius(up.x, up.y, up.z)
            : getPlanetSurfaceRadius(up.x, up.y, up.z);
        const maxAlt = shPlanet === 'ember' ? PLANET2_SHIP_GRAVITY_MAX_ALT : SHIP_GRAVITY_MAX_ALT;
        const altitude = Math.max(0, Math.round(ent.pos.distanceTo(shCenter) - gR));
        ridingShip = {
          id: this.activeShipRide.id,
          seatIdx: this.activeShipRide.seatIdx,
          isDriver: this.activeShipRide.isDriver,
          altitude,
          isInSpace: ent.isInSpace || altitude >= maxAlt,
        };
      }
    }

    const playgroundUI: PlaygroundUIState = {
      ridingSeesaw,
      ridingSwing: this.activeSwingRide ? { ...this.activeSwingRide } : null,
      isSliding: Boolean(this.activeSlideRide),
      nearbySeesaw: this.nearbySeesaw,
      nearbySwing: this.nearbySwing,
      nearbySlide: this.nearbySlide,
      ridingShip,
      nearbyShip: this.nearbyShip,
    };

    this.onHudUpdate({
      connected: this.connected,
      onlineCount: 1 + this.remotePlayers.size,
      selfDNA: this.localRig ? this.localRig.dna : null,
      needsGenderChoice: Boolean(this.localRig && !this.localRig.dna.genderSelected),
      phaseLabel: this.lastTelemetry.phaseLabel,
      cloudLabel: this.lastTelemetry.cloudLabel,
      seasonLabel: this.lastTelemetry.seasonLabel,
      isNight: this.lastTelemetry.isNight,
      isRunning: this.isRunning,
      isRagdoll: this.isRagdoll,
      isClimbingTree: Boolean(this.climbState),
      isFainted: this.faintTimeLeft > 0,
      faintSecondsLeft: Math.ceil(this.faintTimeLeft),
      soundEnabled: this.audio.isEnabled(),
      surface: this.currentSurface,
      currentPlanet: this.activePlanet,
      ageText: this.localRig ? formatCatAgeSpanish(this.localRig.dna.bornAt, serverNow) : '1 seg',
      lifeStageLabel: getCatLifeStageLabel(growthScale),
      growthScale,
      stats: { ...this.selfStats },
      heldItem: this.heldItem,
      interactPrompt: this.interactPrompt,
      houseUI: this.houseUI,
      playgroundUI,
      friends: this.friends,
      nearbyPlayers: Array.from(this.remotePlayers.values()).map((rp) => ({
        playerId: rp.playerId,
        name: rp.rig.dna.name,
        primaryColor: rp.rig.dna.colors.primary,
      })),
      chatMessages: this.chatMessages,
      lastSavedAt: this.lastSavedAt,
      nearbyUnicorn: this.nearbyUnicorn,
      ridingUnicorn: (() => {
        if (!this.activeUnicornRideId) return null;
        const ent = this.unicornEntities.get(this.activeUnicornRideId);
        if (!ent) return null;
        return { id: ent.id, name: ent.state.dna.name, gender: ent.state.dna.gender };
      })(),
    });
  }

  // --- Solis Persistent Unicorn Herd Sync, Grounding, Voices & Proximity Info ---
  private handleUnicornsSync(list: UnicornNetState[]): void {
    const seen = new Set<string>();
    for (const u of list) {
      seen.add(u.id);
      const existing = this.unicornEntities.get(u.id);
      if (existing) {
        const isSelfRiding = u.id === this.activeUnicornRideId;
        if (isSelfRiding && u.riderId && u.riderId !== this.multiplayer.playerId) {
          this.activeUnicornRideId = null;
          this.unicornRideSpeed = 0;
        }
        existing.state = isSelfRiding
          ? { ...u, behavior: existing.state.behavior, speed: this.unicornRideSpeed, riderId: this.multiplayer.playerId }
          : u;
        if (!isSelfRiding) {
          existing.targetDir.set(u.dir.x, u.dir.y, u.dir.z).normalize();
          existing.targetYaw = u.yaw;
          existing.currentSpeed = u.speed;
        }
      } else {
        const rig = buildUnicornRig(u.dna, this.maxAnisotropy);
        this.scene.add(rig.root);
        const dirV = new THREE.Vector3(u.dir.x, u.dir.y, u.dir.z).normalize();
        const ent = {
          id: u.id,
          state: u,
          rig,
          currentDir: dirV.clone(),
          targetDir: dirV.clone(),
          currentYaw: u.yaw,
          targetYaw: u.yaw,
          currentSpeed: u.speed,
          hasInitPos: false,
        };
        this.unicornEntities.set(u.id, ent);
        this.positionUnicornOnSolis(ent, 0);
        ent.hasInitPos = true;
      }
    }
    for (const [id, ent] of this.unicornEntities.entries()) {
      if (!seen.has(id)) {
        if (this.activeUnicornRideId === id) {
          this.activeUnicornRideId = null;
          this.unicornRideSpeed = 0;
        }
        this.scene.remove(ent.rig.root);
        ent.rig.dispose();
        this.unicornEntities.delete(id);
      }
    }
  }

  private handleUnicornMountResult(payload: { ok: boolean; unicornId: string; message?: string }): void {
    if (!payload.ok) {
      if (payload.message) this.onToast(payload.message);
      if (this.activeUnicornRideId === payload.unicornId) {
        this.activeUnicornRideId = null;
        this.unicornRideSpeed = 0;
      }
      this.emitHudSnapshot(true);
      return;
    }
    const ent = this.unicornEntities.get(payload.unicornId);
    if (!ent) return;
    this.activeSeesawRide = null;
    this.activeSwingRide = null;
    this.activeSlideRide = null;
    this.activeShipRide = null;
    this.climbState = null;
    this.isRagdoll = false;
    this.activeUnicornRideId = payload.unicornId;
    this.unicornRideSpeed = 0;
    ent.state.riderId = this.multiplayer.playerId;
    this.onToast(`Montaste a ${ent.state.dna.name}. Usa WASD para caminar, Shift para trotar y Espacio para bajar.`);
    this.emitHudSnapshot(true);
  }

  public mountNearestUnicorn(): void {
    if (this.activeUnicornRideId || this.activeShipRide || this.activeSwingRide || this.activeSeesawRide || this.climbState || this.faintTimeLeft > 0) return;
    if (!this.nearbyUnicorn || !this.nearbyUnicorn.canMount) return;
    const ent = this.unicornEntities.get(this.nearbyUnicorn.id);
    if (!ent) return;
    this.audio.unlock();
    this.audio.playClick();
    if (this.connected) {
      this.multiplayer.mountUnicorn(ent.id);
    } else {
      this.handleUnicornMountResult({ ok: true, unicornId: ent.id });
    }
  }

  public dismountUnicorn(): void {
    if (!this.activeUnicornRideId) return;
    const id = this.activeUnicornRideId;
    const ent = this.unicornEntities.get(id);
    this.activeUnicornRideId = null;
    this.unicornRideSpeed = 0;
    if (this.connected) {
      this.multiplayer.dismountUnicorn();
    }
    if (ent) {
      if (ent.state.riderId === this.multiplayer.playerId) {
        ent.state.riderId = null;
        ent.state.behavior = 'idle';
        ent.currentSpeed = 0;
      }
      // Step gently to the left side of the unicorn onto Solis's ground
      const side = new THREE.Vector3(1.85, 0, 0.25).applyQuaternion(ent.rig.root.quaternion);
      this.playerPos.copy(ent.rig.root.position).add(side);
      const dir = this._v1.copy(this.playerPos).sub(this.planet2Center).normalize();
      const surfR = getPlanet2SurfaceRadius(dir.x, dir.y, dir.z);
      this.playerPos.copy(this.planet2Center).addScaledVector(dir, surfR);
      this.playerUp.copy(dir);
    }
    this.playerVel.set(0, 0, 0);
    this.isGrounded = true;
    this.wasGroundedPrev = true;
    this.coyoteTimeLeft = 0;
    this.audio.playClick();
    this.emitHudSnapshot(true);
  }

  public callUnicornVoice(): void {
    const id = this.activeUnicornRideId ?? this.nearbyUnicorn?.id;
    if (!id) return;
    this.audio.unlock();
    this.handleUnicornVoice(id, 'call');
  }

  private handleUnicornBorn(payload: {
    foals: UnicornNetState[];
    motherName: string;
    fatherName: string;
    isTwins: boolean;
  }): void {
    if (payload.foals.length > 0) {
      const merged = Array.from(this.unicornEntities.values()).map((e) => e.state);
      for (const f of payload.foals) {
        if (!this.unicornEntities.has(f.id)) merged.push(f);
      }
      this.handleUnicornsSync(merged);
    }
    if (this.activePlanet === 'ember') {
      if (payload.isTwins) {
        const names = payload.foals.map((f) => f.dna.name).join(' y ');
        this.onToast(`Nacieron gemelos en Solis: ${names} (de ${payload.motherName} y ${payload.fatherName}).`);
      } else if (payload.foals[0]) {
        this.onToast(`Nació ${payload.foals[0].dna.name} en Solis (de ${payload.motherName} y ${payload.fatherName}).`);
      }
    }
  }

  private handleUnicornVoice(unicornId: string, kind: 'call' | 'court' | 'birth'): void {
    if (this.activePlanet !== 'ember') return;
    const ent = this.unicornEntities.get(unicornId);
    if (!ent) return;
    const dist = this.playerPos.distanceTo(ent.rig.root.position);
    if (dist > 85) return;
    const serverNow = Date.now() + this.serverTimeOffsetMs;
    const growth = getUnicornGrowthProgress(ent.state.bornAt, ent.state.isFounder, serverNow);
    this.audio.playUnicornVoice(ent.state.dna.voice, growth, dist, kind);
  }

  private positionUnicornOnSolis(
    ent: {
      rig: UnicornRig;
      currentDir: THREE.Vector3;
      currentYaw: number;
    },
    _delta: number,
  ): void {
    const up = ent.currentDir;
    const r = getPlanet2SurfaceRadius(up.x, up.y, up.z);
    ent.rig.root.position.set(
      this.planet2Center.x + up.x * r,
      this.planet2Center.y + up.y * r,
      this.planet2Center.z + up.z * r,
    );
    // Construct smooth spherical tangent frame matching server dirToHeadingYaw
    const ref = Math.abs(up.y) < 0.9 ? this._worldUpConst : this._v3.set(1, 0, 0);
    const east = this._v1.crossVectors(ref, up).normalize();
    const north = this._v2.crossVectors(up, east).normalize();
    const sinY = Math.sin(ent.currentYaw);
    const cosY = Math.cos(ent.currentYaw);
    const fwd = this._v4
      .copy(east).multiplyScalar(sinY)
      .addScaledVector(north, cosY)
      .normalize();
    const right = this._v3.crossVectors(up, fwd).normalize();
    const basisMat = this._m4Tmp ?? (this._m4Tmp = new THREE.Matrix4());
    basisMat.makeBasis(right, up, fwd);
    ent.rig.root.quaternion.setFromRotationMatrix(basisMat);
  }

  private _m4Tmp: THREE.Matrix4 | null = null;

  private stepUnicorns(delta: number): void {
    if (this.unicornEntities.size === 0) return;
    const nearSolis =
      this.activePlanet === 'ember' ||
      this.playerPos.distanceToSquared(this.planet2Center) < (PLANET2_RADIUS + 260) * (PLANET2_RADIUS + 260);
    if (!nearSolis) {
      if (this.nearbyUnicorn !== null) {
        this.nearbyUnicorn = null;
        this.emitHudSnapshot(true);
      }
      return;
    }

    const serverNow = Date.now() + this.serverTimeOffsetMs;
    const blend = 1 - Math.exp(-4.5 * delta);
    let closestEnt: {
      id: string;
      state: UnicornNetState;
      rig: UnicornRig;
      dist: number;
    } | null = null;

    for (const ent of this.unicornEntities.values()) {
      const isSelfRidden = ent.id === this.activeUnicornRideId;
      if (!isSelfRidden) {
        // Smooth spherical lerp toward authoritative server position
        ent.currentDir.lerp(ent.targetDir, blend).normalize();
        let yawDiff = ent.targetYaw - ent.currentYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        ent.currentYaw += yawDiff * blend;
        this.positionUnicornOnSolis(ent, delta);
      }

      const dist = this.playerPos.distanceTo(ent.rig.root.position);
      const visibleClose = dist < 240 || isSelfRidden;
      ent.rig.root.visible = true;
      if (visibleClose) {
        const growth = getUnicornGrowthProgress(ent.state.bornAt, ent.state.isFounder, serverNow);
        const preg = getUnicornPregnancyProgress(ent.state, serverNow);
        updateUnicornAnimation(ent.rig, {
          delta,
          elapsed: this.totalElapsed,
          speed: ent.currentSpeed,
          behavior: ent.state.behavior,
          growthProgress: growth,
          pregnancyProgress: preg,
          onHoofStep:
            dist < 42 || isSelfRidden
              ? (intensity) => this.audio.playUnicornHoofStep(isSelfRidden ? 1.5 : dist, intensity)
              : undefined,
        });
      }

      if (!isSelfRidden && dist < 13 && (!closestEnt || dist < closestEnt.dist)) {
        closestEnt = { id: ent.id, state: ent.state, rig: ent.rig, dist };
      }
    }

    const nowPerf = performance.now();
    if (nowPerf - this.lastUnicornHudPushMs >= 260) {
      this.lastUnicornHudPushMs = nowPerf;
      if (closestEnt) {
        const u = closestEnt.state;
        const growth = getUnicornGrowthProgress(u.bornAt, u.isFounder, serverNow);
        const preg = getUnicornPregnancyProgress(u, serverNow);
        const isMature = growth >= 1;
        const stage: UnicornHudInfo['stage'] = !isMature
          ? u.dna.gender === 'male'
            ? 'Potrillo'
            : 'Potrilla'
          : u.dna.generation > 0 && serverNow - u.bornAt < 48 * 3600_000
            ? 'Joven'
            : u.dna.gender === 'male'
              ? 'Adulto'
              : 'Adulta';
        const hoursLeft = u.pregnancy ? Math.max(0, (u.pregnancy.dueAt - serverNow) / 3600_000) : 0;
        this.nearbyUnicorn = {
          id: u.id,
          name: u.dna.name,
          gender: u.dna.gender,
          stage,
          growthPct: Math.round(growth * 100),
          isPregnant: Boolean(u.pregnancy),
          pregnancyPct: Math.round(preg * 100),
          hoursUntilBirth: Number(hoursLeft.toFixed(1)),
          coatColor: u.dna.colors.coatPrimary,
          maneColor: u.dna.colors.manePrimary,
          motherName: u.dna.motherName,
          fatherName: u.dna.fatherName,
          isTwin: u.dna.isTwin,
          offspringCount: u.offspringCount,
          generation: u.dna.generation,
          distanceM: Math.round(closestEnt.dist),
          riderId: u.riderId ?? null,
          canMount:
            !u.riderId &&
            !this.activeUnicornRideId &&
            !this.activeShipRide &&
            !this.activeSwingRide &&
            !this.activeSeesawRide &&
            !this.climbState &&
            this.faintTimeLeft <= 0 &&
            closestEnt.dist < 8.2,
        };
        this.emitHudSnapshot(true);
      } else if (this.nearbyUnicorn !== null) {
        this.nearbyUnicorn = null;
        this.emitHudSnapshot(true);
      }
    }
  }

  // --- Public UI Controls ---
  public toggleRun(): void {
    this.audio.playClick();
    this.isRunning = !this.isRunning;
    this.emitHudSnapshot(true);
  }

  public triggerJump(): void {
    this.audio.unlock();
    if (this.activeSeesawRide) {
      this.leaveSeesaw();
      return;
    }
    if (this.activeSwingRide) {
      this.leaveSwing();
      return;
    }
    if (this.activeUnicornRideId) {
      this.dismountUnicorn();
      return;
    }
    if (this.activeShipRide) return;
    if (this.climbState || this.faintTimeLeft > 0 || this.activeSlideRide) return;
    if ((this.isGrounded || this.coyoteTimeLeft > 0) && !this.isRagdoll) {
      const radialSpeed = this.playerVel.dot(this.playerUp);
      const isOnSolisJump = this.activePlanet === 'ember';
      const solisAdaptJump = Math.min(1, Math.max(0, (this.selfStats.solisAdaptation ?? 0) / 100));
      const adaptJumpBoost =
        (1 + Math.min(0.14, this.selfStats.staminaAdaptation * 0.0014)) *
        (isOnSolisJump ? 1 + solisAdaptJump * 0.28 : 1 + solisAdaptJump * 0.08);
      const jumpImpulse =
        10.6 *
        (this.localRig ? 0.94 + 0.06 * this.localRig.dna.proportions.legLength : 1) *
        adaptJumpBoost;
      let shipRadial = 0;
      if (this.standingOnShipId !== null) {
        const ent = this.shipEntities.get(this.standingOnShipId);
        if (ent) {
          shipRadial = Math.max(0, ent.vel.dot(this.playerUp));
        }
      }
      this.playerVel.addScaledVector(this.playerUp, jumpImpulse + shipRadial - radialSpeed);
      this.standingOnShipId = null;
      this.isGrounded = false;
      this.coyoteTimeLeft = 0;
      const adaptJump = Math.min(1, this.selfStats.staminaAdaptation / 100);
      this.selfStats.jumpsCount += 1;
      this.selfStats.staminaAdaptation = Math.min(100, this.selfStats.staminaAdaptation + 0.08);
      const solisJumpDrain = isOnSolisJump ? 3.4 * (1 - solisAdaptJump * 0.62) : 0;
      if (isOnSolisJump) {
        this.selfStats.solisAdaptation = Math.min(100, (this.selfStats.solisAdaptation ?? 0) + 0.12);
      }
      this.selfStats.energy = Math.max(0, this.selfStats.energy - (0.5 * (1 - adaptJump * 0.7) + solisJumpDrain));
      this.statsDirty = true;
      this.audio.playJump(false);
    }
  }

  public sitNearestSeesaw(): void {
    if (!this.nearbySeesaw || this.activeSeesawRide || this.activeSwingRide || this.activeSlideRide) return;
    this.audio.unlock();
    this.audio.playClick();
    if (this.connected) {
      this.multiplayer.sitSeesaw(this.nearbySeesaw.id, this.nearbySeesaw.side);
      return;
    }
    const ent = this.seesawEntities.get(this.nearbySeesaw.id);
    if (!ent) return;
    const arr = this.nearbySeesaw.side === 'A' ? ent.state.seatsA : ent.state.seatsB;
    const freeIdx = arr.findIndex((s) => s === null);
    if (freeIdx === -1) return;
    arr[freeIdx] = this.multiplayer.playerId;
    this.handlePlaygroundSeatResult({
      ok: true,
      kind: 'seesaw',
      id: ent.id,
      side: this.nearbySeesaw.side,
      seatIdx: freeIdx,
    });
  }

  public leaveSeesaw(): void {
    if (!this.activeSeesawRide) return;
    this.audio.unlock();
    const ent = this.seesawEntities.get(this.activeSeesawRide.id);
    const side = this.activeSeesawRide.side;
    const seatIdx = this.activeSeesawRide.seatIdx;
    this.activeSeesawRide = null;
    if (this.connected) {
      this.multiplayer.leaveSeesaw();
    } else if (ent) {
      const arr = side === 'A' ? ent.state.seatsA : ent.state.seatsB;
      if (arr[seatIdx] === this.multiplayer.playerId) arr[seatIdx] = null;
    }
    if (ent) {
      const localExit = new THREE.Vector3(side === 'A' ? 3.5 : -3.5, 0.4, 2.2);
      const worldExit = localExit.applyQuaternion(ent.quat).add(ent.basePos);
      this.playerPos.copy(worldExit);
      this.playerUp.copy(this.playerPos).normalize();
      const gR = getPlanetSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
      this.playerPos.copy(this.playerUp).multiplyScalar(gR);
      this.prevRadialForClimb = gR;
    }
    // Gentle step-off flush with ground (no jarring forced launch!)
    this.playerVel.set(0, 0, 0);
    this.isGrounded = true;
    this.wasGroundedPrev = true;
    this.coyoteTimeLeft = 0;
    this.audio.playClick();
    this.emitHudSnapshot(true);
  }

  public rockSeesaw(): void {
    if (!this.activeSeesawRide) return;
    this.audio.unlock();
    this.audio.playClick();
    // Instant zero-latency local impulse (no waiting on server round-trip!)
    const ent = this.seesawEntities.get(this.activeSeesawRide.id);
    if (ent) {
      ent.lastLocalRockMs = performance.now();
      const sign = this.activeSeesawRide.side === 'A' ? 1 : -1;
      const nA = ent.state.seatsA.filter(Boolean).length;
      const nB = ent.state.seatsB.filter(Boolean).length;
      const boost = nA > 0 && nA === nB ? 1.55 : 0.75;
      ent.displayAngVel = Math.max(-2.6, Math.min(2.6, ent.displayAngVel + sign * boost));
      if (!this.connected) {
        ent.state.angularVel = ent.displayAngVel;
      }
    }
    if (this.connected) {
      this.multiplayer.rockSeesaw();
    }
  }

  public sitSwingLevel(level: 0 | 1 | 2): void {
    if (!this.nearbySwing || this.activeSwingRide || this.activeSeesawRide || this.activeSlideRide) return;
    this.audio.unlock();
    this.audio.playClick();
    if (this.connected) {
      this.multiplayer.sitSwing(this.nearbySwing.id, level);
      return;
    }
    const ent = this.swingEntities.get(this.nearbySwing.id);
    if (!ent) return;
    const base = level * 3;
    let freeSeat = -1;
    for (let i = 0; i < 3; i++) {
      if (ent.state.seats[base + i] === null) {
        freeSeat = i;
        break;
      }
    }
    if (freeSeat === -1) return;
    ent.state.seats[base + freeSeat] = this.multiplayer.playerId;
    this.handlePlaygroundSeatResult({
      ok: true,
      kind: 'swing',
      id: ent.id,
      level,
      seatIdx: freeSeat,
    });
  }

  private applySwingPumpImpulse(playSound: boolean): void {
    if (!this.activeSwingRide) return;
    if (playSound) {
      this.audio.unlock();
      this.audio.playClick();
    }
    const swingGOverL = 12.2;
    const swingTargetAng = 1.38;
    const swingMaxVel = 5.10;
    const swingMaxEnergy = swingGOverL * (1 - Math.cos(swingTargetAng));
    const now = performance.now();
    this.lastLocalSwingPumpMs = now;
    this.lastSwingKeyPumpMs = now;
    // Instant local phase-aware pump — short quick start, builds faster & higher naturally!
    const ent = this.swingEntities.get(this.activeSwingRide.id);
    if (ent) {
      const gIdx = this.activeSwingRide.level * 3 + this.activeSwingRide.seatIdx;
      const curVel = ent.displayAngVels[gIdx];
      const curAng = ent.displayAngles[gIdx];
      const energy = 0.5 * curVel * curVel + swingGOverL * (1 - Math.cos(curAng));
      const headroom = Math.max(0, 1 - energy / swingMaxEnergy);
      const phase = 0.38 + 0.62 * Math.pow(Math.max(0, Math.cos(curAng)), 1.25);
      const dir =
        Math.abs(curVel) > 0.12
          ? Math.sign(curVel)
          : Math.abs(curAng) > 0.08
            ? -Math.sign(curAng)
            : -1;
      const speedBoost = (0.34 + 0.44 * phase) * Math.pow(headroom, 0.68);
      ent.displayAngVels[gIdx] = Math.max(-swingMaxVel, Math.min(swingMaxVel, curVel + dir * speedBoost));
    }
    if (this.connected) {
      this.multiplayer.pumpSwing();
    }
  }

  public pumpSwing(): void {
    this.applySwingPumpImpulse(true);
  }

  public setSwingPumpHeld(active: boolean): void {
    if (!this.activeSwingRide) {
      this.swingPumpHeld = false;
      return;
    }
    const wasHeld = this.swingPumpHeld;
    this.swingPumpHeld = active;
    if (active && !wasHeld) {
      this.applySwingPumpImpulse(true);
    }
  }

  public leaveSwing(): void {
    if (!this.activeSwingRide) return;
    this.audio.unlock();
    this.swingPumpHeld = false;
    const ride = this.activeSwingRide;
    const ent = this.swingEntities.get(ride.id);
    this.activeSwingRide = null;
    if (this.connected) {
      this.multiplayer.leaveSwing();
    } else if (ent) {
      const gIdx = ride.level * 3 + ride.seatIdx;
      if (ent.state.seats[gIdx] === this.multiplayer.playerId) ent.state.seats[gIdx] = null;
    }
    if (ent) {
      const localExit = new THREE.Vector3(0, 0.4, 4.2);
      const worldExit = localExit.applyQuaternion(ent.quat).add(ent.basePos);
      this.playerPos.copy(worldExit);
      this.playerUp.copy(this.playerPos).normalize();
      const gR = getPlanetSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
      this.playerPos.copy(this.playerUp).multiplyScalar(gR);
      this.prevRadialForClimb = gR;
    }
    // Smooth step-off right onto the grass (zero jarring launch!)
    this.playerVel.set(0, 0, 0);
    this.isGrounded = true;
    this.wasGroundedPrev = true;
    this.coyoteTimeLeft = 0;
    this.audio.playClick();
    this.emitHudSnapshot(true);
  }

  public startSlide(): void {
    if (!this.nearbySlide || this.activeSlideRide || this.activeSeesawRide || this.activeSwingRide || this.activeShipRide) return;
    this.audio.unlock();
    this.audio.playClick();
    this.slideHasQuat = false;
    this.slideBankRoll = 0;
    this.slideEntryBlend = 0;
    this.slideEntryStartPos.copy(this.playerPos);
    this.activeSlideRide = {
      towerId: this.nearbySlide.towerId,
      slideIdx: this.nearbySlide.slideIdx,
      distAlong: 0.0,
      speed: 4.2,
    };
    this.isRagdoll = false;
    this.emitHudSnapshot(true);
  }

  private emitShipSeatScreenPrompts(): void {
    if (!this.onShipSeatPrompts) return;
    if (!this.nearbyShip || this.nearbyShip.availableSeats.length === 0) {
      if (this.shipPromptsVisible) {
        this.shipPromptsVisible = false;
        this.onShipSeatPrompts([]);
      }
      return;
    }
    const ent = this.shipEntities.get(this.nearbyShip.id);
    if (!ent) {
      if (this.shipPromptsVisible) {
        this.shipPromptsVisible = false;
        this.onShipSeatPrompts([]);
      }
      return;
    }
    this.shipPromptsVisible = true;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const proj = this._v5;
    const prompts: ShipSeatScreenPrompt[] = [];

    for (const s of this.nearbyShip.availableSeats) {
      if (ent.seats[s.seatIdx] !== null) continue;
      const anchor = ent.model.seatAnchors[s.seatIdx];
      if (anchor) {
        anchor.getWorldPosition(proj);
      } else {
        const sc = SHIP_SEAT_LOCAL_COORDS[s.seatIdx];
        proj.set(sc.x, sc.y, sc.z).applyQuaternion(ent.quat).add(ent.pos);
      }
      // Lift prompt cleanly above backrest/headrest so button hovers right over the seat
      this._v4.set(0, s.isDriver ? 1.25 : 1.02, 0).applyQuaternion(ent.quat);
      proj.add(this._v4);
      proj.project(this.camera);

      const onScreen = proj.z >= -1 && proj.z <= 1 && proj.x >= -0.96 && proj.x <= 0.96 && proj.y >= -0.94 && proj.y <= 0.92;
      prompts.push({
        shipId: ent.id,
        seatIdx: s.seatIdx,
        isDriver: s.isDriver,
        isClosest: s.isClosest,
        label: s.label,
        screenX: (proj.x * 0.5 + 0.5) * w,
        screenY: (-proj.y * 0.5 + 0.5) * h,
        onScreen,
      });
    }
    this.onShipSeatPrompts(prompts);
  }

  public sitShipSeat(seatIdx: number, shipId?: number): void {
    const targetShipId = typeof shipId === 'number' ? shipId : this.nearbyShip?.id;
    if (
      targetShipId === undefined ||
      !Number.isInteger(seatIdx) ||
      seatIdx < 0 ||
      seatIdx > 6 ||
      this.activeShipRide ||
      this.activeSeesawRide ||
      this.activeSwingRide ||
      this.activeSlideRide
    ) {
      return;
    }
    const ent = this.shipEntities.get(targetShipId);
    if (!ent) return;
    // Strict client-side exclusivity guard: refuse occupied seats!
    if (ent.seats[seatIdx] !== null && ent.seats[seatIdx] !== this.multiplayer.playerId) {
      this.onToast(seatIdx === 6 ? 'El asiento del conductor ya está ocupado.' : 'Ese asiento ya está ocupado.');
      return;
    }
    this.audio.unlock();
    if (this.connected) {
      this.multiplayer.sitShip(ent.id, seatIdx);
      return;
    }
    ent.seats[seatIdx] = this.multiplayer.playerId;
    this.handleShipSeatResult({
      ok: true,
      shipId: ent.id,
      seatIdx,
    });
  }

  public sitShipPassenger(): void {
    if (!this.nearbyShip || this.nearbyShip.closestPassengerSeat === null) return;
    this.sitShipSeat(this.nearbyShip.closestPassengerSeat, this.nearbyShip.id);
  }

  public sitShipDriver(): void {
    if (!this.nearbyShip || !this.nearbyShip.driverAvailable) return;
    this.sitShipSeat(6, this.nearbyShip.id);
  }

  public setShipThrustUp(active: boolean): void {
    if (!this.activeShipRide?.isDriver) {
      this.shipThrustUp = false;
      return;
    }
    this.audio.unlock();
    this.shipThrustUp = active;
  }

  public setShipThrustDown(active: boolean): void {
    if (!this.activeShipRide?.isDriver) {
      this.shipThrustDown = false;
      return;
    }
    this.audio.unlock();
    this.shipThrustDown = active;
  }

  public leaveShip(): void {
    if (!this.activeShipRide) return;
    this.audio.unlock();
    const ride = this.activeShipRide;
    const ent = this.shipEntities.get(ride.id);
    this.activeShipRide = null;
    this.shipThrustUp = false;
    this.shipThrustDown = false;
    this.multiplayer.leaveShip();

    if (ent) {
      ent.seats[ride.seatIdx] = null;
      const shPlanet = this.detectActivePlanet(ent.pos, this.activePlanet);
      const shCenter = shPlanet === 'ember' ? this.planet2Center : this._zeroVec;
      this.activePlanet = shPlanet;
      const up = this._v1.copy(ent.pos).sub(shCenter).normalize();
      const gR =
        shPlanet === 'ember'
          ? getPlanet2SurfaceRadius(up.x, up.y, up.z)
          : getPlanetSurfaceRadius(up.x, up.y, up.z);
      const alt = Math.max(0, ent.pos.distanceTo(shCenter) - gR);

      if (alt > 2.0) {
        // High in air or out in space: step safely onto the ship's open deck!
        const seat = SHIP_SEAT_LOCAL_COORDS[ride.seatIdx];
        const standX = seat.x === 0 ? 0.55 : seat.x * 0.72;
        const standZ = Math.max(-SHIP_HULL_HALF_L + 0.65, seat.z - 0.55);
        const standWorld = new THREE.Vector3(standX, SHIP_DECK_Y + 0.08, standZ)
          .applyQuaternion(ent.quat)
          .add(ent.pos);
        this.playerPos.copy(standWorld);
        this.standingOnShipId = ent.id;
        this.playerVel.copy(ent.vel);
        this.isGrounded = true;
      } else {
        // Landed: step cleanly off to the side of the hull flush with THIS planet's terrain (zero bounce/jump!)
        const side = ride.seatIdx % 2 === 0 ? -1 : 1;
        const exitWorld = new THREE.Vector3(side * (SHIP_HULL_HALF_W + 1.25), 0.1, 0)
          .applyQuaternion(ent.quat)
          .add(ent.pos);
        this.playerPos.copy(exitWorld);
        this.playerUp.copy(this.playerPos).sub(shCenter).normalize();
        const egR =
          shPlanet === 'ember'
            ? getPlanet2SurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z)
            : getPlanetSurfaceRadius(this.playerUp.x, this.playerUp.y, this.playerUp.z);
        this.playerPos.copy(shCenter).addScaledVector(this.playerUp, egR);
        this.playerVel.set(0, 0, 0);
        this.standingOnShipId = null;
        this.isGrounded = true;
      }
      this.activeTrampolineIdx = null;
      this.lastContactWasTrampoline = false;
      this.coyoteTimeLeft = 0;
      this.wasGroundedPrev = true;
      if (ent.isInSpace && alt > 2.0) {
        this.playerUp.set(0, 1, 0).applyQuaternion(ent.quat).normalize();
      } else {
        this.shipWasInSpace = false;
        this.playerUp.copy(this.playerPos).sub(shCenter).normalize();
      }
      this.reorthogonalizeTangent(this.playerForward, this.playerUp);
      this.reorthogonalizeTangent(this.camForwardBasis, this.playerUp);
      this.prevRadialForClimb = this.playerPos.distanceTo(shCenter);
      if (this.localRig) {
        this.localRig.root.position.copy(this.playerPos);
        this.buildOrientationFromUpForward(this.localRig.root.quaternion, this.playerUp, this.playerForward);
        this.localRig.root.updateMatrixWorld(true);
      }
    }

    this.audio.playClick();
    this.emitHudSnapshot(true);
  }

  public triggerScratch(): void {
    if (!this.localRig || this.climbState || this.isRagdoll || this.faintTimeLeft > 0 || this.activeSeesawRide || this.activeSwingRide || this.activeSlideRide || this.activeShipRide) return;
    const nowMs = performance.now();
    if (nowMs - this.lastScratchLocalMs < 540) return;
    this.lastScratchLocalMs = nowMs;
    this.audio.unlock();

    const dna = this.localRig.dna;
    this.localRig.animState.scratchTimer = this.localRig.animState.scratchDuration;
    this.localRig.animState.angryTimer = 1.9;
    this.localRig.animState.meowMouthTimer = 0.45;
    updateCatChatBubble(this.localRig, '¡Fsss!', 1300);

    // Subtle realistic forward lunge impulse during claw swipe
    this.playerVel.addScaledVector(this.playerForward, 3.6);
    if (this.isGrounded) {
      this.playerVel.addScaledVector(this.playerUp, 1.4);
      this.isGrounded = false;
    }

    this.audio.playAngryMeow(dna.voice, 1.0, dna.gender ?? 'female', dna.patternSeed, true);
    this.multiplayer.sendScratch({
      x: this.playerForward.x,
      y: this.playerForward.y,
      z: this.playerForward.z,
    });
  }

  public toggleHouseDoor(houseId: number, door: 'front' | 'left' | 'right'): void {
    const h = this.houseEntities.get(houseId);
    if (!h) return;
    this.audio.unlock();
    const ownsKey = this.connected
      ? h.state.keyOwnerId === this.multiplayer.playerId
      : this.ownedHouseKeys.has(houseId);

    if (door === 'front' && h.state.frontLocked && !ownsKey) {
      this.audio.playLatchToggle(true);
      this.onToast(`Solo quien tenga la ${h.data.keyName} puede quitar el seguro o abrir esta puerta.`);
      return;
    }

    if (this.connected) {
      const nowMs = performance.now();
      this.lastHouseDoorSfxMs = nowMs;
      const willOpen = door === 'front'
        ? (h.state.frontLocked ? true : !h.state.frontOpen)
        : door === 'left' ? !h.state.roomLeftOpen : !h.state.roomRightOpen;
      this.audio.playDoorToggle(willOpen);
      this.multiplayer.toggleHouseDoor(houseId, door);
    } else {
      const next = { ...h.state };
      if (door === 'front') {
        if (next.frontLocked && ownsKey) {
          next.frontLocked = false;
          next.frontOpen = true;
        } else {
          next.frontOpen = !next.frontOpen;
        }
      } else if (door === 'left') {
        next.roomLeftOpen = !next.roomLeftOpen;
      } else {
        next.roomRightOpen = !next.roomRightOpen;
      }
      this.handleHouseUpdated(next);
    }
  }

  public toggleHouseLock(houseId: number): void {
    const h = this.houseEntities.get(houseId);
    if (!h) return;
    this.audio.unlock();
    const isInside = this.currentIndoorHouseId === houseId;
    const ownsKey = this.connected
      ? h.state.keyOwnerId === this.multiplayer.playerId
      : this.ownedHouseKeys.has(houseId);
    if (!ownsKey) {
      this.audio.playLatchToggle(true);
      this.onToast(`Solo quien tenga la ${h.data.keyName} puede poner o quitar el seguro.`);
      return;
    }

    if (this.connected) {
      this.lastHouseDoorSfxMs = performance.now();
      this.audio.playLatchToggle(!h.state.frontLocked);
      this.multiplayer.toggleHouseLock(houseId, isInside);
    } else {
      const next = { ...h.state };
      next.frontLocked = !next.frontLocked;
      if (next.frontLocked) next.frontOpen = false;
      this.handleHouseUpdated(next);
    }
  }

  public takeHouseKey(houseId: number): void {
    const h = this.houseEntities.get(houseId);
    if (!h) return;
    this.audio.unlock();
    if (h.state.keyOwnerId && h.state.keyOwnerId !== this.multiplayer.playerId) {
      this.onToast(`Otro jugador ya tiene la ${h.data.keyName}. Debe dejarla en su lugar primero.`);
      return;
    }
    if (this.ownedHouseKeys.has(houseId)) return;

    h.state.keyOwnerId = this.multiplayer.playerId;
    this.ownedHouseKeys.add(houseId);
    h.model.keyHangGroup.visible = false;
    saveHouseKeysBackup(this.multiplayer.playerId, Array.from(this.ownedHouseKeys));
    this.audio.playKeyChime(true);
    this.persistLocalRecord();
    if (this.connected) this.multiplayer.takeHouseKey(houseId);
    this.onToast(`Tomaste la ${h.data.keyName}. Solo tú puedes poner o quitar el seguro de ${h.data.name}.`);
    this.emitHudSnapshot(true);
  }

  public returnHouseKey(houseId: number): void {
    const h = this.houseEntities.get(houseId);
    if (!h) return;
    this.audio.unlock();
    if (h.state.keyOwnerId && h.state.keyOwnerId !== this.multiplayer.playerId) return;
    if (!this.ownedHouseKeys.has(houseId)) return;

    h.state.keyOwnerId = null;
    this.ownedHouseKeys.delete(houseId);
    h.model.keyHangGroup.visible = true;
    saveHouseKeysBackup(this.multiplayer.playerId, Array.from(this.ownedHouseKeys));
    this.audio.playKeyChime(false);
    this.persistLocalRecord();
    if (this.connected) this.multiplayer.returnHouseKey(houseId);
    this.onToast(`Dejaste la ${h.data.keyName} colgada en su lugar. Ahora otro jugador puede tomarla.`);
    this.emitHudSnapshot(true);
  }

  public triggerInteract(): void {
    if (!this.localRig || !this.interactPrompt || this.heldItem || this.climbState) return;
    this.audio.unlock();
    const p = this.interactPrompt;

    if (p.kind === 'tree_fruit') {
      const treeIdx = this.treeColliders.findIndex((t) => t.id === p.targetId);
      if (treeIdx === -1) return;
      const tr = this.treeColliders[treeIdx];
      const approachDir = this._v1.copy(this.playerUp).addScaledVector(tr.dir, -this.playerUp.dot(tr.dir));
      if (approachDir.lengthSq() < 1e-6) approachDir.set(1, 0, 0);
      approachDir.normalize();
      const trunkInwardDir = approachDir.clone().negate();
      this.climbState = {
        phase: 'approach',
        treeIdx,
        approachDir,
        trunkInwardDir,
        progress: 0,
        climbPhase: 0,
        timer: 0,
        pluckedSent: false,
      };
      this.activeTrampolineIdx = null;
      this.interactPrompt = null;
      this.audio.playClick();
      this.emitHudSnapshot(true);
    } else if (p.kind === 'potato_plant') {
      const pp = this.potatoPlants.find((x) => x.id === p.targetId);
      if (!pp) return;
      pp.tuberGroup.visible = false;
      if (!this.connected) {
        pp.readyAtMs = Date.now() + 150_000;
      }
      this.biteAnimTimer = 0.45;
      this.heldItem = { itemType: 'potato' };
      setCatHeldItem(this.localRig, this.heldItem);
      if (this.connected) {
        this.multiplayer.pickPotato(pp.id);
      }
      this.persistLocalRecord();
      this.audio.playClick();
      this.onToast('¡Recogiste una papa! Puedes comerla o soltarla.');
      this.interactPrompt = null;
      this.emitHudSnapshot(true);
    } else if (p.kind === 'dropped_item') {
      const itemId = String(p.targetId);
      const ent = this.droppedWorldItems.get(itemId);
      if (!ent) return;
      this.biteAnimTimer = 0.42;
      this.heldItem = { itemType: ent.data.itemType, fruitKind: ent.data.fruitKind };
      setCatHeldItem(this.localRig, this.heldItem);
      if (this.connected) {
        this.multiplayer.pickupDroppedItem(itemId);
      } else {
        this.handleItemRemoved(itemId);
      }
      this.persistLocalRecord();
      this.audio.playClick();
      this.interactPrompt = null;
      this.emitHudSnapshot(true);
    }
  }

  public eatHeldItem(): void {
    if (!this.localRig || !this.heldItem) return;
    this.audio.unlock();
    const isPotato = this.heldItem.itemType === 'potato';
    const label = isPotato ? 'papa' : FRUIT_NAMES[this.heldItem.fruitKind || 'peach'].toLowerCase();
    this.biteAnimTimer = 0.55;
    this.heldItem = null;
    setCatHeldItem(this.localRig, null);
    if (this.connected) {
      this.multiplayer.eatItem();
    } else {
      this.selfStats.energy = Math.min(100, Number((this.selfStats.energy + (isPotato ? 34 : 20)).toFixed(2)));
      this.selfStats.strength = Number((this.selfStats.strength + (isPotato ? 1.5 : 0.6)).toFixed(2));
      this.statsDirty = true;
    }
    this.persistLocalRecord();
    this.audio.playUniqueMeow(
      this.localRig.dna.voice,
      0.55,
      this.localRig.dna.gender ?? 'female',
      this.localRig.dna.patternSeed,
    );
    updateCatChatBubble(this.localRig, '¡Ñam!', 2200);
    this.onToast(
      isPotato
        ? `Comiste una ${label}: +34 energía y +1.5 fuerza.`
        : `Comiste ${label}: +20 energía y +0.6 fuerza.`,
    );
    this.emitHudSnapshot(true);
  }

  public dropHeldItem(): void {
    if (!this.localRig || !this.heldItem) return;
    this.audio.unlock();
    const item = this.heldItem;
    const dropPos = this.playerPos.clone().addScaledVector(this.playerForward, 1.05);
    const dir = dropPos.clone().normalize();
    this.heldItem = null;
    setCatHeldItem(this.localRig, null);
    if (this.connected) {
      this.multiplayer.dropItem({ x: dropPos.x, y: dropPos.y, z: dropPos.z });
    } else {
      this.spawnDroppedWorldItem({
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        itemType: item.itemType,
        fruitKind: item.fruitKind,
        pos: { x: dropPos.x, y: dropPos.y, z: dropPos.z },
        dir: { x: dir.x, y: dir.y, z: dir.z },
        droppedBy: this.multiplayer.playerId,
        droppedAt: Date.now(),
      });
    }
    this.persistLocalRecord();
    this.audio.playClick();
    this.onToast('Lo dejaste en el suelo. Quedará ahí hasta que alguien lo recoja.');
    this.emitHudSnapshot(true);
  }

  public triggerMeow(): void {
    if (!this.localRig) return;
    const dna = this.localRig.dna;
    this.audio.playUniqueMeow(dna.voice, 1.0, dna.gender ?? 'female', dna.patternSeed);
    triggerCatMeowAnimation(this.localRig, dna.voice.durationSec);
    updateCatChatBubble(this.localRig, '¡Miau!', 2400);
    this.multiplayer.sendMeow({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z });
  }

  public triggerEmote(emote: EmoteType): void {
    this.audio.playClick();
    if (this.isRagdoll) this.isRagdoll = false;
    this.currentEmote = emote;
    this.emoteTimeLeft = emote === 'sleep' ? 8.0 : 3.2;
    if (emote === 'purr' && this.localRig) {
      const dna = this.localRig.dna;
      this.audio.playUniqueMeow(dna.voice, 0.72, dna.gender ?? 'female', dna.patternSeed);
      triggerCatMeowAnimation(this.localRig, dna.voice.durationSec * 0.9);
      updateCatChatBubble(this.localRig, 'Purrr…', 2600);
    }
    this.emitHudSnapshot(true);
  }

  public toggleRagdoll(): void {
    this.audio.playClick();
    this.isRagdoll = !this.isRagdoll;
    if (this.isRagdoll) {
      this.audio.playLanding(this.currentSurface, 8.5);
    }
    this.emitHudSnapshot(true);
  }

  public toggleSound(): void {
    this.audio.setEnabled(!this.audio.isEnabled());
    this.emitHudSnapshot(true);
  }

  public zoomCamera(deltaDist: number): void {
    this.audio.playClick();
    this.camDist = Math.max(4.5, Math.min(24, this.camDist + deltaDist));
  }

  public sendChat(text: string): void {
    const clean = text.trim();
    if (!clean) return;
    this.audio.playClick();
    if (this.connected) {
      this.multiplayer.sendChat(clean);
      return;
    }
    const localMsg: ChatMessage = {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      playerId: this.multiplayer.playerId,
      author: this.localRig?.dna.name ?? 'Mi gato',
      color: this.localRig?.dna.colors.primary ?? '#d8a48f',
      text: clean.slice(0, 140),
      timestamp: Date.now(),
    };
    this.handleChatMessage(localMsg);
  }

  public addFriend(playerId: string): void {
    this.audio.playClick();
    const rp = this.remotePlayers.get(playerId);
    if (rp && !this.friends.some((f) => f.playerId === playerId)) {
      this.friends = this.mergeFriendLists(this.friends, [
        {
          playerId: rp.playerId,
          name: rp.rig.dna.name,
          primaryColor: rp.rig.dna.colors.primary,
          addedAt: Date.now(),
        },
      ]);
      saveFriendsBackup(this.multiplayer.playerId, this.friends);
      this.emitHudSnapshot(true);
    }
    this.multiplayer.addFriend(playerId);
    this.onToast('Amigo guardado en tu lista.');
  }

  public refreshOnlinePlayers(): void {
    if (this.connected) {
      this.lastPeriodicRosterMs = performance.now();
      this.multiplayer.requestRoster();
    }
  }

  public teleportToPlayer(targetId: string): void {
    this.audio.unlock();
    this.audio.playClick();
    const rp = this.remotePlayers.get(targetId);
    if (rp) {
      this.applyTeleportNextTo(rp.targetPos, rp.rig.dna.name);
      return;
    }
    if (this.connected) {
      this.multiplayer.teleportToPlayer(targetId);
    } else {
      this.onToast('Conectando al servidor…');
    }
  }

  private handleTeleportTarget(payload: { targetId: string; name: string; pos: Vec3Tuple }): void {
    const dest = new THREE.Vector3(payload.pos.x, payload.pos.y, payload.pos.z);
    if (dest.lengthSq() < 1) return;
    this.applyTeleportNextTo(dest, payload.name);
  }

  private applyTeleportNextTo(targetPos: THREE.Vector3, targetName: string): void {
    if (!this.localRig) return;
    if (this.activeSeesawRide) {
      this.activeSeesawRide = null;
      this.multiplayer.leaveSeesaw();
    }
    if (this.activeSwingRide) {
      this.activeSwingRide = null;
      this.multiplayer.leaveSwing();
    }
    if (this.activeShipRide) {
      this.activeShipRide = null;
      this.shipThrustUp = false;
      this.shipThrustDown = false;
      this.multiplayer.leaveShip();
    }
    if (this.activeUnicornRideId) {
      this.activeUnicornRideId = null;
      this.unicornRideSpeed = 0;
      this.multiplayer.dismountUnicorn();
    }
    this.standingOnShipId = null;
    this.activeSlideRide = null;
    this.climbState = null;
    this.activeTrampolineIdx = null;
    this.isRagdoll = false;
    this.ragdollRecoverTimer = 0;

    const targetUp = targetPos.clone().normalize();
    // Pick a clean tangent direction ~2.8 units away from target cat so we never overlap inside them
    let sideDir = new THREE.Vector3().subVectors(this.playerPos, targetPos);
    sideDir.addScaledVector(targetUp, -sideDir.dot(targetUp));
    if (sideDir.lengthSq() < 0.01) {
      sideDir = new THREE.Vector3(1, 0, 0);
      if (Math.abs(targetUp.x) > 0.85) sideDir.set(0, 0, 1);
      sideDir.addScaledVector(targetUp, -sideDir.dot(targetUp));
    }
    sideDir.normalize();

    const destPos = targetPos.clone().addScaledVector(sideDir, 2.8);
    const destUp = destPos.clone().normalize();
    const ground = this.sampleGroundAt(destUp, targetPos.length() + 1.0);
    destPos.copy(destUp).multiplyScalar(Math.max(ground.radius, targetPos.length()));

    this.playerPos.copy(destPos);
    this.playerUp.copy(destUp);
    this.playerVel.set(0, 0, 0);
    this.isGrounded = true;
    this.currentSurface = ground.surface;
    this.prevRadialForClimb = destPos.length();

    // Face the other cat gracefully
    this.playerForward.subVectors(targetPos, destPos);
    this.reorthogonalizeTangent(this.playerForward, this.playerUp);
    this.camForwardBasis.copy(this.playerForward);

    // Snap rig & camera immediately so arrival looks crisp
    this.buildOrientationFromUpForward(this._q1, this.playerUp, this.playerForward);
    this.localRig.root.position.copy(this.playerPos);
    this.localRig.root.quaternion.copy(this._q1);
    this.camCurrentPos
      .copy(this.playerPos)
      .addScaledVector(this.playerUp, 4.2)
      .addScaledVector(this.camForwardBasis, -this.camDist);
    this.camLookTarget.copy(this.playerPos).addScaledVector(this.playerUp, 1.3);

    // Broadcast arrival immediately to everyone on the server
    if (this.connected) {
      const q = this.localRig.root.quaternion;
      this.multiplayer.sendMove({
        pos: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
        quat: { x: q.x, y: q.y, z: q.z, w: q.w },
        vel: { x: 0, y: 0, z: 0 },
        speed: 0,
        isGrounded: true,
        isRunning: this.isRunning,
        isRagdoll: false,
        isClimbingTree: false,
        isFainted: this.faintTimeLeft > 0,
        emote: null,
        emoteTimeLeft: 0,
        surface: this.currentSurface,
      });
    }

    this.onToast(`Llegaste donde ${targetName}.`);
    this.emitHudSnapshot(true);
  }

  public setJoystick(x: number, y: number): void {
    this.joystickX = x;
    this.joystickY = y;
  }

  public selectGender(gender: CatGender): void {
    if (!this.localRig || this.localRig.dna.genderSelected) return;
    this.audio.unlock();
    this.audio.playClick();
    if (this.connected) {
      // Server authoritatively picks a globally unique invented gendered name and broadcasts player:gender_updated
      this.multiplayer.selectGender(gender);
      return;
    }
    const takenNames = new Set<string>();
    for (const rp of this.remotePlayers.values()) takenNames.add(rp.rig.dna.name);
    for (const fr of this.friends) takenNames.add(fr.name);
    const genderedName = pickUniqueGenderedName(gender, takenNames, this.localRig.dna.seed ^ Date.now());
    const updatedDna: CatDNA = {
      ...this.localRig.dna,
      name: genderedName,
      gender,
      genderSelected: true,
    };
    this.localGenderChosenOffline = true;
    this.localRenamedOffline = true;
    this.handlePlayerGenderUpdated(this.multiplayer.playerId, updatedDna);
  }

  public previewOwnMeow(): void {
    if (this.localRig) {
      const dna = this.localRig.dna;
      this.audio.playUniqueMeow(dna.voice, 1.0, dna.gender ?? 'female', dna.patternSeed);
      triggerCatMeowAnimation(this.localRig, dna.voice.durationSec);
    }
  }

  public returnToSpawn(): void {
    this.audio.unlock();
    this.audio.playClick();

    // Cleanly exit any active ride, ship, climb, or ragdoll before teleporting
    if (this.activeShipRide) {
      const ride = this.activeShipRide;
      const ent = this.shipEntities.get(ride.id);
      this.activeShipRide = null;
      this.shipThrustUp = false;
      this.shipThrustDown = false;
      if (this.connected) {
        this.multiplayer.leaveShip();
      } else if (ent && ent.seats[ride.seatIdx] === this.multiplayer.playerId) {
        ent.seats[ride.seatIdx] = null;
      }
    }
    if (this.activeUnicornRideId) {
      const ent = this.unicornEntities.get(this.activeUnicornRideId);
      this.activeUnicornRideId = null;
      this.unicornRideSpeed = 0;
      if (this.connected) {
        this.multiplayer.dismountUnicorn();
      } else if (ent && ent.state.riderId === this.multiplayer.playerId) {
        ent.state.riderId = null;
      }
    }
    if (this.activeSeesawRide) {
      const ride = this.activeSeesawRide;
      const ent = this.seesawEntities.get(ride.id);
      this.activeSeesawRide = null;
      if (this.connected) {
        this.multiplayer.leaveSeesaw();
      } else if (ent) {
        const arr = ride.side === 'A' ? ent.state.seatsA : ent.state.seatsB;
        if (arr[ride.seatIdx] === this.multiplayer.playerId) arr[ride.seatIdx] = null;
      }
    }
    if (this.activeSwingRide) {
      const ride = this.activeSwingRide;
      const ent = this.swingEntities.get(ride.id);
      this.activeSwingRide = null;
      this.swingPumpHeld = false;
      if (this.connected) {
        this.multiplayer.leaveSwing();
      } else if (ent) {
        const gIdx = ride.level * 3 + ride.seatIdx;
        if (ent.state.seats[gIdx] === this.multiplayer.playerId) ent.state.seats[gIdx] = null;
      }
    }

    this.activeSlideRide = null;
    this.standingOnShipId = null;
    this.climbState = null;
    this.isRagdoll = false;
    this.currentEmote = null;
    this.emoteTimeLeft = 0;
    this.activeTrampolineIdx = null;
    this.nearbySeesaw = null;
    this.nearbySwing = null;
    this.nearbySlide = null;
    this.nearbyShip = null;
    this.lastNearbyShipSig = '';
    this.interactPrompt = null;
    this.onShipSeatPrompts?.([]);

    // Exact shared spawn hub (North Pole meadow on Planeta Gatuno where all players appear)
    this.activePlanet = 'main';
    const spawnR = getPlanetSurfaceRadius(0, 1, 0);
    this.playerUp.set(0, 1, 0);
    this.playerPos.set(0, spawnR, 0);
    this.playerForward.set(0, 0, 1);
    this.camForwardBasis.set(0, 0, 1);
    this.playerVel.set(0, 0, 0);
    this.coyoteTimeLeft = 0;
    this.lastContactWasTrampoline = false;
    this.exhaustedFromRun = false;
    this.prevRadialForClimb = spawnR;
    this.isGrounded = true;
    this.wasGroundedPrev = true;

    if (this.localRig) {
      this.localRig.root.position.copy(this.playerPos);
      this.buildOrientationFromUpForward(this.localRig.root.quaternion, this.playerUp, this.playerForward);
      this.localRig.root.updateMatrixWorld(true);
    }

    // Snap camera immediately so returning from space or Solis feels crisp & instant
    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const vertDist = Math.sin(this.camPitch) * this.camDist;
    this.camCurrentPos
      .copy(this.playerPos)
      .addScaledVector(this.playerUp, vertDist + 1.45)
      .addScaledVector(this.camForwardBasis, -horizDist);
    this.camLookTarget.copy(this.playerPos).addScaledVector(this.playerUp, 1.35);
    this.camera.up.copy(this.playerUp);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camLookTarget);

    this.lastNetSendMs = 0; // Push updated spawn position to server on next tick
    this.persistLocalRecord();
    this.onToast('Volviste al punto de inicio.');
    this.emitHudSnapshot(true);
  }

  public renameSelf(rawName: string): boolean {
    if (!this.localRig) return false;
    const clean = rawName
      .replace(/[\u0000-\u001F\u007F<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 18);
    if (!clean) {
      this.onToast('Escribe un nombre válido para tu gato.');
      return false;
    }
    this.audio.unlock();
    this.audio.playClick();
    this.handlePlayerRenamed(this.multiplayer.playerId, clean);
    if (this.connected) {
      this.multiplayer.rename(clean);
    } else {
      this.localRenamedOffline = true;
    }
    this.persistLocalRecord();
    this.onToast(`Nombre guardado: ${clean}`);
    return true;
  }

  // --- Event Listeners ---
  private readonly handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.audio.unlock();
    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      if (!this.activeShipRide?.isDriver) {
        this.triggerJump();
      }
    } else if ((e.code === 'KeyW' || e.code === 'ArrowUp') && !e.repeat && this.activeSwingRide) {
      this.applySwingPumpImpulse(false);
    } else if (e.code === 'KeyR') {
      this.toggleRagdoll();
    } else if (e.code === 'KeyM') {
      this.triggerMeow();
    } else if (e.code === 'KeyE') {
      if (this.interactPrompt) {
        this.triggerInteract();
      } else if (this.houseUI?.nearDoor) {
        this.toggleHouseDoor(this.houseUI.houseId, this.houseUI.nearDoor.door);
      } else if (this.houseUI?.nearKeyHook) {
        if (this.houseUI.ownsKey) this.returnHouseKey(this.houseUI.houseId);
        else if (!this.houseUI.keyTakenByOther) this.takeHouseKey(this.houseUI.houseId);
      } else if (this.nearbyUnicorn?.canMount && !this.activeUnicornRideId) {
        this.mountNearestUnicorn();
      }
    } else if (e.code === 'KeyF') {
      this.triggerScratch();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!this.isRunning) {
        this.isRunning = true;
        this.emitHudSnapshot(true);
      }
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly handleWindowBlur = (): void => {
    this.keys.clear();
    this.shipThrustUp = false;
    this.shipThrustDown = false;
    this.swingPumpHeld = false;
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    this.isDraggingCamera = true;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingCamera) return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;

    // Accumulate camera drag deltas for silky frame-rate-independent smoothing in stepCamera
    this.pendingCamYaw += -dx * 0.0085;
    this.pendingCamPitch += dy * 0.0072;
  };

  private readonly handlePointerUp = (): void => {
    this.isDraggingCamera = false;
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    this.camDist = Math.max(4.5, Math.min(24, this.camDist + e.deltaY * 0.01));
  };

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private readonly handleBeforeUnload = (): void => {
    this.persistLocalRecord();
    if (!this.localRig || !this.connected) return;
    const q = this.localRig.root.quaternion;
    this.multiplayer.sendSaveBeacon(
      { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
      { x: q.x, y: q.y, z: q.z, w: q.w },
      this.selfStats,
      this.friends,
    );
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.handleBeforeUnload();
    }
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    this.multiplayer.disconnect();
    this.audio.dispose();

    for (const sh of this.shipEntities.values()) {
      sh.model.dispose();
    }
    this.shipEntities.clear();
    if (this.shipMetalPbr) {
      this.shipMetalPbr.map.dispose();
      this.shipMetalPbr.bumpMap.dispose();
      this.shipMetalPbr.roughnessMap.dispose();
      this.shipMetalPbr = null;
    }
    if (this.shipDeckPbr) {
      this.shipDeckPbr.map.dispose();
      this.shipDeckPbr.bumpMap.dispose();
      this.shipDeckPbr.roughnessMap.dispose();
      this.shipDeckPbr = null;
    }
    if (this.shipSeatPbr) {
      this.shipSeatPbr.map.dispose();
      this.shipSeatPbr.bumpMap.dispose();
      this.shipSeatPbr.roughnessMap.dispose();
      this.shipSeatPbr = null;
    }

    for (const h of this.houseEntities.values()) {
      this.disposeObject3D(h.model.group);
    }
    this.houseEntities.clear();
    if (this.houseTextures) {
      this.houseTextures.wall.albedoMap.dispose();
      this.houseTextures.wall.normalMap.dispose();
      this.houseTextures.wall.roughnessMap.dispose();
      this.houseTextures.floor.albedoMap.dispose();
      this.houseTextures.floor.normalMap.dispose();
      this.houseTextures.floor.roughnessMap.dispose();
      this.houseTextures.roof.albedoMap.dispose();
      this.houseTextures.roof.normalMap.dispose();
      this.houseTextures.roof.roughnessMap.dispose();
      this.houseTextures.door.albedoMap.dispose();
      this.houseTextures.door.normalMap.dispose();
      this.houseTextures.door.roughnessMap.dispose();
      this.houseTextures = null;
    }
    if (this.rockTextures) {
      this.rockTextures.albedoMap.dispose();
      this.rockTextures.normalMap.dispose();
      this.rockTextures.roughnessMap.dispose();
      this.rockTextures = null;
    }

    if (this.planet2Group) {
      this.disposeObject3D(this.planet2Group);
      this.planet2Group = null;
    }
    for (const ent of this.unicornEntities.values()) {
      this.scene.remove(ent.rig.root);
      ent.rig.dispose();
    }
    this.unicornEntities.clear();
    if (this.solisDustPoints) {
      this.solisDustPoints.geometry.dispose();
      this.solisDustMat?.dispose();
      this.solisDustPoints = null;
      this.solisDustMat = null;
    }
    if (this.solisKickPoints) {
      this.solisKickPoints.geometry.dispose();
      this.solisKickMat?.dispose();
      this.solisKickPoints = null;
      this.solisKickMat = null;
    }
    if (this.localRig) disposeCatRig(this.localRig);
    for (const rp of this.remotePlayers.values()) disposeCatRig(rp.rig);
    this.contactShadowTex.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
