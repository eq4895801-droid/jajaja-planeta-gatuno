import type { UnicornNetState } from './unicornGenetics';

export type FurPattern =
  | 'solid'
  | 'bicolor'
  | 'tabby'
  | 'calico'
  | 'siamese'
  | 'tuxedo'
  | 'dappled';

export type EmoteType = 'dance' | 'purr' | 'spin' | 'sleep';

export type CatGender = 'female' | 'male';

export type HeldItemType = 'fruit' | 'potato';

export type FruitKind = 'cherry' | 'peach' | 'plum' | 'orange' | 'lemon';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export interface HeldItemState {
  itemType: HeldItemType;
  fruitKind?: FruitKind;
}

export interface CatStats {
  energy: number;            // 0 - 100
  strength: number;          // grows from eating potatoes/fruits, climbing, running, fighting
  staminaAdaptation: number; // 0 - 100 adaptation from running, jumping & hill climbing
  solisAdaptation?: number;  // 0 - 100 adaptation to Solis's 3× gravity & heat (starts at 0)
  resistance?: number;       // 0 - 100 subtle toughness gained from every scratch/fight
  hp?: number;               // 0 - 100 vitality; faint when 0 or overwhelmed by much stronger cat
  fightsCount?: number;
  distanceRunM: number;
  jumpsCount: number;
  hillClimbM: number;
}

export interface DroppedItemState {
  id: string;
  itemType: HeldItemType;
  fruitKind?: FruitKind;
  pos: Vec3Tuple;
  dir: Vec3Tuple;
  droppedBy: string;
  droppedAt: number;
}

export type SurfaceType = 'dirt' | 'grass' | 'rock' | 'water' | 'wood' | 'trampoline' | 'tile';

export interface CatProportions {
  scale: number;        // 0.86 - 1.14
  build: number;        // 0.85 - 1.22 (torso girth)
  torsoLength: number;  // 0.90 - 1.16
  legLength: number;    // 0.88 - 1.16
  tailLength: number;   // 0.85 - 1.32
  tailThickness: number;// 0.82 - 1.22
  neckLength: number;   // 0.85 - 1.18
  headScale: number;    // 0.92 - 1.12
  earScale: number;     // 0.88 - 1.22
  earSpread: number;    // 0.88 - 1.18
  muzzleWidth: number;  // 0.88 - 1.16
}

export interface CatColors {
  primary: string;
  secondary: string;
  marking: string;
  eyes: string;
  innerEar: string;
  nose: string;
  pawPads: string;
}

export interface CatVoiceDNA {
  basePitchHz: number;      // 245 - 660 Hz (always pleasant & distinct)
  peakRatio: number;        // 1.22 - 1.62
  endRatio: number;         // 0.72 - 1.05
  durationSec: number;      // 0.34 - 0.68
  vibratoHz: number;        // 4.0 - 7.8
  vibratoDepth: number;     // 0.008 - 0.028
  formantFreqHz: number;    // 1050 - 2350
  formantQ: number;         // 2.2 - 5.2
  breathiness: number;      // 0.04 - 0.14
  contourShape: 'arch' | 'rise' | 'dipRise' | 'gentle';
}

export interface CatAnimationDNA {
  blinkIntervalSec: number;   // 2.3 - 5.8
  blinkDurationSec: number;   // 0.11 - 0.24
  doubleBlinkChance: number;  // 0.12 - 0.48
  earTwitchInterval: number;  // 1.8 - 4.9
  earAsymmetry: number;       // -0.14 - 0.14
  earRestTilt: number;        // -0.10 - 0.14
  tailSwaySpeed: number;      // 1.4 - 3.6
  tailSwayAmp: number;        // 0.18 - 0.42
  tailCurl: number;           // 0.15 - 0.65
  tailPhaseOffset: number;    // 0 - Math.PI * 2
  breathingRate: number;      // 1.2 - 2.4
  headTiltHabit: number;      // -0.09 - 0.09
  gaitBounceFactor: number;   // 0.85 - 1.22
}

export type CatTailStyle =
  | 'long_whip'
  | 'plume'
  | 'lynx_bob'
  | 'curled_sabre'
  | 'slender_tuft';

export interface CatMorphology {
  eyeSize: number;         // 0.86 - 1.18
  eyeSlant: number;        // 0.11 - 0.36 rad
  eyeRoundness: number;    // 0.68 - 0.94
  eyeSpacing: number;      // 0.39 - 0.49
  pupilWidth: number;      // 0.24 - 0.47
  waistTuck: number;       // 0.24 - 0.42 (always slender visible waist)
  chestDepth: number;      // 0.28 - 0.44
  hipWidth: number;        // 0.14 - 0.30
  shoulderWidth: number;   // 0.11 - 0.25
  torsoArch: number;       // -0.04 - 0.08
  craniumWidth: number;    // 0.90 - 1.09
  cheekFullness: number;   // 0.06 - 0.20
  snoutLength: number;     // 0.88 - 1.16
  earTipRoundness: number; // 0.22 - 0.92
  earWidthScale: number;   // 0.84 - 1.24
  earTuftLength: number;   // 0.55 - 1.45
  tailStyle: CatTailStyle;
  tailRestLift: number;    // -1.12 - -0.52 rad
  tailRingCount: number;   // 3 - 9
}

export interface CatDNA {
  signatureHash: string;
  seed: number;
  name: string;
  pattern: FurPattern;
  patternSeed: number;
  proportions: CatProportions;
  morphology?: CatMorphology;
  colors: CatColors;
  voice: CatVoiceDNA;
  animation: CatAnimationDNA;
  gender?: CatGender;
  genderSelected?: boolean;
  joinOrder?: number;
  isBabyStart?: boolean;
  bornAt: number;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface QuatTuple {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface FriendEntry {
  playerId: string;
  name: string;
  primaryColor: string;
  addedAt: number;
}

export interface SavedPlayerRecord {
  playerId: string;
  dna: CatDNA;
  position: Vec3Tuple;
  quaternion: QuatTuple;
  friends: FriendEntry[];
  stats?: CatStats;
  heldItem?: HeldItemState | null;
  houseKeys?: number[]; // Permanently owned house IDs whose keys the player took
  lastSeen: number;
}

export interface PlayerNetState {
  playerId: string;
  dna: CatDNA;
  pos: Vec3Tuple;
  quat: QuatTuple;
  vel: Vec3Tuple;
  speed: number;
  isGrounded: boolean;
  isRunning: boolean;
  isRagdoll: boolean;
  isClimbingTree?: boolean;
  isFainted?: boolean;
  isSitting?: boolean;
  isSliding?: boolean;
  emote: EmoteType | null;
  emoteTimeLeft: number;
  surface: SurfaceType;
  heldItem?: HeldItemState | null;
  stats?: CatStats;
  lastUpdated: number;
}

export interface YarnBallNetState {
  id: number;
  radius: number;
  color: string;
  pos: Vec3Tuple;
  vel: Vec3Tuple;
  quat: QuatTuple;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  author: string;
  color: string;
  text: string;
  timestamp: number;
}

export interface SeesawNetState {
  id: number;
  seatsA: Array<string | null>; // length 3
  seatsB: Array<string | null>; // length 3
  angle: number;                // radians (+ = Side A down, - = Side B down)
  angularVel: number;
  rockPhase: number;
}

export interface SwingNetState {
  id: number;
  seats: Array<string | null>; // length 9 (level 0: 0..2, level 1: 3..5, level 2: 6..8)
  angles: number[];            // length 9
  angVels: number[];           // length 9
}

export interface ShipNetState {
  id: number;
  pos: Vec3Tuple;
  quat: QuatTuple;
  vel: Vec3Tuple;
  seats: Array<string | null>; // length 7: 0..5 passengers, 6 driver
  thrustUp: boolean;
  thrustDown: boolean;
  isInSpace: boolean;
}

export interface HouseDoorNetState {
  houseId: number;
  frontOpen: boolean;
  frontLocked: boolean;
  roomLeftOpen: boolean;
  roomRightOpen: boolean;
  keyOwnerId?: string | null; // Strictly ONE player at a time can own a house's key!
}

export interface WorldClockState {
  serverStartEpochMs: number;
  dayCycleSeconds: number;
  initialTimeOffsetSec: number;
}

export type ClientToServerMessage =
  | { type: 'auth:join'; playerId: string }
  | {
      type: 'player:move';
      pos: Vec3Tuple;
      quat: QuatTuple;
      vel: Vec3Tuple;
      speed: number;
      isGrounded: boolean;
      isRunning: boolean;
      isRagdoll: boolean;
      isClimbingTree?: boolean;
      isFainted?: boolean;
      isSitting?: boolean;
      isSliding?: boolean;
      emote: EmoteType | null;
      emoteTimeLeft: number;
      surface: SurfaceType;
    }
  | { type: 'player:meow'; pos: Vec3Tuple }
  | { type: 'player:chat'; text: string }
  | { type: 'player:select_gender'; gender: CatGender; preserveName?: string }
  | { type: 'player:rename'; name: string }
  | { type: 'player:request_roster' }
  | { type: 'combat:scratch'; dir: Vec3Tuple }
  | { type: 'world:pluck_fruit'; treeId: number; fruitKind: FruitKind }
  | { type: 'world:pick_potato'; plantId: number }
  | { type: 'world:drop_item'; pos: Vec3Tuple }
  | { type: 'world:eat_item' }
  | { type: 'world:pickup_dropped'; itemId: string }
  | { type: 'player:sync_stats'; stats: CatStats }
  | { type: 'yarn:push'; id: number; pos: Vec3Tuple; vel: Vec3Tuple; quat: QuatTuple }
  | { type: 'friend:add'; friendId: string }
  | { type: 'friend:restore_backup'; friends: FriendEntry[] }
  | { type: 'player:teleport_to'; targetId: string }
  | { type: 'playground:seesaw_sit'; seesawId: number; side: 'A' | 'B' }
  | { type: 'playground:seesaw_leave' }
  | { type: 'playground:seesaw_rock' }
  | { type: 'playground:swing_sit'; swingId: number; level: 0 | 1 | 2 }
  | { type: 'playground:swing_pump' }
  | { type: 'playground:swing_leave' }
  | { type: 'ship:sit'; shipId: number; seatIdx: number }
  | { type: 'ship:leave' }
  | {
      type: 'ship:update';
      shipId: number;
      pos: Vec3Tuple;
      quat: QuatTuple;
      vel: Vec3Tuple;
      thrustUp: boolean;
      thrustDown: boolean;
      isInSpace: boolean;
    }
  | { type: 'house:door_toggle'; houseId: number; door: 'front' | 'left' | 'right' }
  | { type: 'house:lock_toggle'; houseId: number; isInside?: boolean }
  | { type: 'house:take_key'; houseId: number }
  | { type: 'house:return_key'; houseId: number }
  | { type: 'unicorn:mount'; unicornId: string }
  | { type: 'unicorn:dismount' }
  | {
      type: 'unicorn:ride_input';
      unicornId: string;
      pos: Vec3Tuple;
      dir: Vec3Tuple;
      yaw: number;
      speed: number;
      behavior: 'idle' | 'walk' | 'trot';
    };

export type ServerToClientMessage =
  | {
      type: 'world:welcome';
      self: SavedPlayerRecord;
      players: PlayerNetState[];
      yarnBalls: YarnBallNetState[];
      droppedItems: DroppedItemState[];
      fruitCooldowns: Record<string, number>;
      potatoCooldowns: Record<string, number>;
      chatHistory: ChatMessage[];
      worldClock: WorldClockState;
      serverTimeMs: number;
      seesaws: SeesawNetState[];
      swings: SwingNetState[];
      ships: ShipNetState[];
      houses: HouseDoorNetState[];
      unicorns?: UnicornNetState[];
    }
  | { type: 'player:joined'; player: PlayerNetState }
  | { type: 'player:moved'; player: Omit<PlayerNetState, 'dna'> }
  | { type: 'player:left'; playerId: string }
  | { type: 'player:gender_updated'; playerId: string; dna: CatDNA }
  | { type: 'player:renamed'; playerId: string; name: string }
  | { type: 'player:held_changed'; playerId: string; heldItem: HeldItemState | null }
  | { type: 'player:stats_updated'; stats: CatStats }
  | {
      type: 'world:fruit_plucked';
      treeId: number;
      readyAtMs: number;
      playerId: string;
      fruitKind: FruitKind;
    }
  | {
      type: 'world:potato_picked';
      plantId: number;
      readyAtMs: number;
      playerId: string;
    }
  | { type: 'world:item_dropped'; item: DroppedItemState; playerId: string }
  | { type: 'world:item_removed'; itemId: string; playerId: string }
  | {
      type: 'player:meowed';
      playerId: string;
      pos: Vec3Tuple;
      voice: CatVoiceDNA;
      gender?: CatGender;
      patternSeed?: number;
    }
  | { type: 'player:roster'; players: PlayerNetState[] }
  | {
      type: 'combat:swung';
      attackerId: string;
      pos: Vec3Tuple;
      voice: CatVoiceDNA;
      gender?: CatGender;
      patternSeed?: number;
      isAngryHiss: boolean;
    }
  | {
      type: 'combat:hit';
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
    }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'yarn:updated'; ball: YarnBallNetState }
  | { type: 'friend:list'; friends: FriendEntry[] }
  | { type: 'player:teleport_target'; targetId: string; name: string; pos: Vec3Tuple }
  | { type: 'playground:seesaw_updated'; seesaw: SeesawNetState }
  | { type: 'playground:swing_updated'; swing: SwingNetState }
  | {
      type: 'playground:seat_result';
      ok: boolean;
      kind: 'seesaw' | 'swing';
      id: number;
      side?: 'A' | 'B';
      seatIdx?: number;
      level?: 0 | 1 | 2;
      message?: string;
    }
  | { type: 'ship:updated'; ship: ShipNetState }
  | {
      type: 'ship:seat_result';
      ok: boolean;
      shipId: number;
      seatIdx?: number;
      message?: string;
    }
  | { type: 'house:updated'; house: HouseDoorNetState }
  | { type: 'player:house_keys_updated'; houseKeys: number[] }
  | { type: 'unicorn:sync'; unicorns: UnicornNetState[] }
  | { type: 'unicorn:born'; foals: UnicornNetState[]; motherName: string; fatherName: string; isTwins: boolean }
  | { type: 'unicorn:voice'; unicornId: string; kind: 'call' | 'court' | 'birth' }
  | { type: 'unicorn:mount_result'; ok: boolean; unicornId: string; message?: string }
  | { type: 'save:ack'; savedAt: number };
