import type {
  CatDNA,
  CatGender,
  CatStats,
  CatVoiceDNA,
  ChatMessage,
  ClientToServerMessage,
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
  ServerToClientMessage,
  ShipNetState,
  SurfaceType,
  SwingNetState,
  Vec3Tuple,
  WorldClockState,
  YarnBallNetState,
} from '../shared/types';
import type { UnicornNetState } from '../shared/unicornGenetics';
import { createRng } from '../shared/planetMath';
import { generateCatMorphology, pickUniqueGenderedName } from '../shared/catMorphology';

const PLAYER_ID_KEY = 'planeta_gatuno_permanent_player_id';
const FRIENDS_BACKUP_KEY = 'planeta_gatuno_friends_backup_v1';
const STATS_BACKUP_KEY = 'planeta_gatuno_stats_backup_v1';
const LOCAL_RECORD_KEY = 'planeta_gatuno_local_record_v1';
const HOUSE_KEYS_BACKUP_KEY = 'planeta_gatuno_house_keys_v1';

export interface LocalPlayerCache {
  record: SavedPlayerRecord;
  fromServer: boolean;
}

const LOCAL_CAT_PALETTES = [
  { primary: '#9c7f5e', secondary: '#d8c29e', marking: '#2f2720', innerEar: '#cfb49d', nose: '#a86759', pawPads: '#5c463e' },
  { primary: '#8c7258', secondary: '#cdb594', marking: '#28201b', innerEar: '#c9ad96', nose: '#9f6154', pawPads: '#543f37' },
  { primary: '#b38d62', secondary: '#ead4b0', marking: '#3d2c1e', innerEar: '#dbbea4', nose: '#ba7260', pawPads: '#6e5042' },
  { primary: '#8a8681', secondary: '#d8d4cc', marking: '#2b2927', innerEar: '#c7b8b2', nose: '#9e6b6a', pawPads: '#574e4e' },
  { primary: '#c28a5c', secondary: '#efd8be', marking: '#6e3d21', innerEar: '#e3bfa8', nose: '#c27160', pawPads: '#875748' },
  { primary: '#ab877d', secondary: '#e8d9d2', marking: '#4d3632', innerEar: '#d9bbb2', nose: '#ad6c69', pawPads: '#6e514e' },
  { primary: '#a69682', secondary: '#e6dccb', marking: '#463b30', innerEar: '#d4c1ae', nose: '#a36e61', pawPads: '#635247' },
  { primary: '#6e5a49', secondary: '#c7b39e', marking: '#241b16', innerEar: '#b59c8c', nose: '#87554b', pawPads: '#453630' },
  { primary: '#969390', secondary: '#e3e0da', marking: '#3a3735', innerEar: '#cfc2c0', nose: '#996e72', pawPads: '#5e5658' },
];

const LOCAL_EYE_COLORS = [
  '#e6a825', '#56a868', '#d98b1e', '#63a6d4', '#9eb84c',
  '#52a8a4', '#cc7626', '#96b274', '#ecc044', '#7e95c7',
];

const LOCAL_FUR_PATTERNS: CatDNA['pattern'][] = [
  'tabby', 'tabby', 'tabby', 'dappled', 'siamese', 'bicolor', 'calico', 'tuxedo', 'solid',
];

const LOCAL_CONTOURS: Array<CatVoiceDNA['contourShape']> = ['arch', 'rise', 'dipRise', 'gentle'];

function hashString32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function lerpNum(min: number, max: number, t: number): number {
  return min + (max - min) * t;
}

export function generateLocalCatDNA(playerId: string): CatDNA {
  const seed = hashString32(`${playerId}:${Date.now()}:${Math.random()}`);
  const rng = createRng(seed);
  const palette = LOCAL_CAT_PALETTES[Math.floor(rng() * LOCAL_CAT_PALETTES.length)];
  const pattern = LOCAL_FUR_PATTERNS[Math.floor(rng() * LOCAL_FUR_PATTERNS.length)];
  const eyes = LOCAL_EYE_COLORS[Math.floor(rng() * LOCAL_EYE_COLORS.length)];
  const name = pickUniqueGenderedName('female', new Set(), seed);
  const patternSeed = Math.floor(rng() * 999999);
  const morphology = generateCatMorphology(patternSeed + seed);
  const signatureHash = seed.toString(16).padStart(8, '0') + patternSeed.toString(16).padStart(8, '0');

  return {
    signatureHash: signatureHash.slice(0, 16),
    seed,
    name,
    pattern,
    patternSeed,
    proportions: {
      scale: Number(lerpNum(0.93, 1.11, rng()).toFixed(3)),
      build: Number(lerpNum(0.78, 0.94, rng()).toFixed(3)),
      torsoLength: Number(lerpNum(1.04, 1.24, rng()).toFixed(3)),
      legLength: Number(lerpNum(1.02, 1.24, rng()).toFixed(3)),
      tailLength: Number(lerpNum(1.12, 1.48, rng()).toFixed(3)),
      tailThickness: Number(lerpNum(0.72, 1.06, rng()).toFixed(3)),
      neckLength: Number(lerpNum(1.30, 1.62, rng()).toFixed(3)),
      headScale: Number(lerpNum(0.90, 1.05, rng()).toFixed(3)),
      earScale: Number(lerpNum(1.04, 1.28, rng()).toFixed(3)),
      earSpread: Number(lerpNum(0.90, 1.12, rng()).toFixed(3)),
      muzzleWidth: Number(lerpNum(0.86, 1.06, rng()).toFixed(3)),
    },
    morphology,
    colors: { ...palette, eyes },
    voice: {
      basePitchHz: Number(lerpNum(245, 655, rng()).toFixed(2)),
      peakRatio: Number(lerpNum(1.24, 1.56, rng()).toFixed(3)),
      endRatio: Number(lerpNum(0.76, 1.02, rng()).toFixed(3)),
      durationSec: Number(lerpNum(0.36, 0.64, rng()).toFixed(3)),
      vibratoHz: Number(lerpNum(4.2, 7.2, rng()).toFixed(2)),
      vibratoDepth: Number(lerpNum(0.008, 0.024, rng()).toFixed(4)),
      formantFreqHz: Number(lerpNum(1150, 2250, rng()).toFixed(1)),
      formantQ: Number(lerpNum(2.4, 4.8, rng()).toFixed(2)),
      breathiness: Number(lerpNum(0.04, 0.12, rng()).toFixed(3)),
      contourShape: LOCAL_CONTOURS[Math.floor(rng() * LOCAL_CONTOURS.length)],
    },
    animation: {
      blinkIntervalSec: Number(lerpNum(2.4, 5.6, rng()).toFixed(2)),
      blinkDurationSec: Number(lerpNum(0.11, 0.23, rng()).toFixed(3)),
      doubleBlinkChance: Number(lerpNum(0.14, 0.45, rng()).toFixed(2)),
      earTwitchInterval: Number(lerpNum(1.9, 4.8, rng()).toFixed(2)),
      earAsymmetry: Number(lerpNum(-0.13, 0.13, rng()).toFixed(3)),
      earRestTilt: Number(lerpNum(-0.08, 0.13, rng()).toFixed(3)),
      tailSwaySpeed: Number(lerpNum(1.45, 3.45, rng()).toFixed(2)),
      tailSwayAmp: Number(lerpNum(0.19, 0.40, rng()).toFixed(3)),
      tailCurl: Number(lerpNum(0.18, 0.66, rng()).toFixed(3)),
      tailPhaseOffset: Number((rng() * Math.PI * 2).toFixed(3)),
      breathingRate: Number(lerpNum(1.25, 2.35, rng()).toFixed(2)),
      headTiltHabit: Number(lerpNum(-0.08, 0.08, rng()).toFixed(3)),
      gaitBounceFactor: Number(lerpNum(0.88, 1.18, rng()).toFixed(3)),
    },
    gender: 'female',
    genderSelected: false,
    joinOrder: 1,
    isBabyStart: false,
    bornAt: Date.now(),
  };
}

export function loadLocalPlayerRecord(playerId: string): LocalPlayerCache | null {
  try {
    const raw = localStorage.getItem(LOCAL_RECORD_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, LocalPlayerCache>;
    const entry = map?.[playerId];
    if (!entry || !entry.record || !entry.record.dna || !entry.record.dna.colors) return null;
    return entry;
  } catch {
    return null;
  }
}

export function saveLocalPlayerRecord(
  playerId: string,
  record: SavedPlayerRecord,
  fromServer: boolean,
): void {
  try {
    const raw = localStorage.getItem(LOCAL_RECORD_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, LocalPlayerCache>) : {};
    map[playerId] = { record, fromServer };
    localStorage.setItem(LOCAL_RECORD_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getOrCreatePermanentPlayerId(): string {
  try {
    const existing = localStorage.getItem(PLAYER_ID_KEY);
    if (existing && existing.length >= 6) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? 'cat_' + crypto.randomUUID()
        : 'cat_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(PLAYER_ID_KEY, created);
    return created;
  } catch {
    return 'cat_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

export function loadFriendsBackup(playerId: string): FriendEntry[] {
  try {
    const raw = localStorage.getItem(FRIENDS_BACKUP_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, unknown>;
    const list = map?.[playerId];
    if (!Array.isArray(list)) return [];
    return list.filter(
      (f): f is FriendEntry =>
        Boolean(f) &&
        typeof (f as FriendEntry).playerId === 'string' &&
        (f as FriendEntry).playerId.length >= 6 &&
        typeof (f as FriendEntry).name === 'string',
    );
  } catch {
    return [];
  }
}

export function saveFriendsBackup(playerId: string, friends: FriendEntry[]): void {
  try {
    const raw = localStorage.getItem(FRIENDS_BACKUP_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, FriendEntry[]>) : {};
    map[playerId] = friends;
    localStorage.setItem(FRIENDS_BACKUP_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadStatsBackup(playerId: string): Partial<CatStats> | null {
  try {
    const raw = localStorage.getItem(STATS_BACKUP_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, Partial<CatStats>>;
    const entry = map?.[playerId];
    return entry && typeof entry === 'object' ? entry : null;
  } catch {
    return null;
  }
}

export function saveStatsBackup(playerId: string, stats: CatStats): void {
  try {
    const raw = localStorage.getItem(STATS_BACKUP_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, Partial<CatStats>>) : {};
    const prev = map[playerId] || {};
    map[playerId] = {
      strength: Math.max(Number(prev.strength || 0), Number(stats.strength || 10)),
      staminaAdaptation: Math.max(Number(prev.staminaAdaptation || 0), Number(stats.staminaAdaptation || 0)),
      solisAdaptation: Math.max(Number(prev.solisAdaptation || 0), Number(stats.solisAdaptation || 0)),
      resistance: Math.max(Number(prev.resistance || 0), Number(stats.resistance || 0)),
      distanceRunM: Math.max(Number(prev.distanceRunM || 0), Number(stats.distanceRunM || 0)),
      jumpsCount: Math.max(Number(prev.jumpsCount || 0), Number(stats.jumpsCount || 0)),
      hillClimbM: Math.max(Number(prev.hillClimbM || 0), Number(stats.hillClimbM || 0)),
      fightsCount: Math.max(Number(prev.fightsCount || 0), Number(stats.fightsCount || 0)),
    };
    localStorage.setItem(STATS_BACKUP_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHouseKeysBackup(playerId: string): number[] {
  try {
    const raw = localStorage.getItem(HOUSE_KEYS_BACKUP_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, unknown>;
    const list = map?.[playerId];
    if (!Array.isArray(list)) return [];
    return list.filter((x): x is number => typeof x === 'number' && Number.isInteger(x));
  } catch {
    return [];
  }
}

export function saveHouseKeysBackup(playerId: string, keys: number[]): void {
  try {
    const raw = localStorage.getItem(HOUSE_KEYS_BACKUP_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number[]>) : {};
    map[playerId] = Array.from(new Set(keys));
    localStorage.setItem(HOUSE_KEYS_BACKUP_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export interface MultiplayerCallbacks {
  onWelcome: (data: {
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
    houses: HouseDoorNetState[];
    unicorns: UnicornNetState[];
  }) => void;
  onPlayerJoined: (player: PlayerNetState) => void;
  onPlayerMoved: (player: Omit<PlayerNetState, 'dna'>) => void;
  onPlayerLeft: (playerId: string) => void;
  onPlayerRoster: (players: PlayerNetState[]) => void;
  onPlayerGenderUpdated: (playerId: string, dna: CatDNA) => void;
  onPlayerRenamed: (playerId: string, name: string) => void;
  onPlayerHeldChanged: (playerId: string, heldItem: HeldItemState | null) => void;
  onPlayerStatsUpdated: (stats: CatStats) => void;
  onCombatSwung: (payload: {
    attackerId: string;
    pos: Vec3Tuple;
    voice: CatVoiceDNA;
    gender?: CatGender;
    patternSeed?: number;
    isAngryHiss: boolean;
  }) => void;
  onCombatHit: (payload: {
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
  }) => void;
  onFruitPlucked: (treeId: number, readyAtMs: number, playerId: string, fruitKind: FruitKind) => void;
  onPotatoPicked: (plantId: number, readyAtMs: number, playerId: string) => void;
  onItemDropped: (item: DroppedItemState, playerId: string) => void;
  onItemRemoved: (itemId: string, playerId: string) => void;
  onPlayerMeowed: (
    playerId: string,
    pos: Vec3Tuple,
    voice: CatVoiceDNA,
    gender?: CatGender,
    patternSeed?: number,
  ) => void;
  onChatMessage: (message: ChatMessage) => void;
  onYarnUpdated: (ball: YarnBallNetState) => void;
  onFriendList: (friends: FriendEntry[]) => void;
  onTeleportTarget: (payload: { targetId: string; name: string; pos: Vec3Tuple }) => void;
  onSeesawUpdated: (seesaw: SeesawNetState) => void;
  onSwingUpdated: (swing: SwingNetState) => void;
  onPlaygroundSeatResult: (payload: {
    ok: boolean;
    kind: 'seesaw' | 'swing';
    id: number;
    side?: 'A' | 'B';
    seatIdx?: number;
    level?: 0 | 1 | 2;
    message?: string;
  }) => void;
  onShipUpdated: (ship: ShipNetState) => void;
  onShipSeatResult: (payload: {
    ok: boolean;
    shipId: number;
    seatIdx?: number;
    message?: string;
  }) => void;
  onHouseUpdated: (house: HouseDoorNetState) => void;
  onHouseKeysUpdated: (houseKeys: number[]) => void;
  onUnicornsSync?: (unicorns: UnicornNetState[]) => void;
  onUnicornBorn?: (payload: { foals: UnicornNetState[]; motherName: string; fatherName: string; isTwins: boolean }) => void;
  onUnicornVoice?: (unicornId: string, kind: 'call' | 'court' | 'birth') => void;
  onUnicornMountResult?: (payload: { ok: boolean; unicornId: string; message?: string }) => void;
  onConnectionChange: (connected: boolean) => void;
  onSessionReplaced?: () => void;
}

export class MultiplayerClient {
  public readonly playerId: string;
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks;
  private closedByUser = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;

  constructor(callbacks: MultiplayerCallbacks) {
    this.playerId = getOrCreatePermanentPlayerId();
    this.callbacks = callbacks;
  }

  public connect(): void {
    this.closedByUser = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closedByUser) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      this.callbacks.onConnectionChange(false);
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.callbacks.onConnectionChange(true);
      this.send({ type: 'auth:join', playerId: this.playerId });
    };

    ws.onmessage = (event) => {
      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerToClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'world:welcome') {
        const offset = msg.serverTimeMs - Date.now();
        this.callbacks.onWelcome({
          self: msg.self,
          players: msg.players,
          yarnBalls: msg.yarnBalls,
          droppedItems: msg.droppedItems || [],
          fruitCooldowns: msg.fruitCooldowns || {},
          potatoCooldowns: msg.potatoCooldowns || {},
          chatHistory: msg.chatHistory,
          worldClock: msg.worldClock,
          serverTimeOffsetMs: offset,
          seesaws: msg.seesaws || [],
          swings: msg.swings || [],
          ships: msg.ships || [],
          houses: msg.houses || [],
          unicorns: msg.unicorns || [],
        });
      } else if (msg.type === 'player:joined') {
        this.callbacks.onPlayerJoined(msg.player);
      } else if (msg.type === 'player:moved') {
        this.callbacks.onPlayerMoved(msg.player);
      } else if (msg.type === 'player:left') {
        this.callbacks.onPlayerLeft(msg.playerId);
      } else if (msg.type === 'player:roster') {
        this.callbacks.onPlayerRoster(msg.players);
      } else if (msg.type === 'player:gender_updated') {
        this.callbacks.onPlayerGenderUpdated(msg.playerId, msg.dna);
      } else if (msg.type === 'player:renamed') {
        this.callbacks.onPlayerRenamed(msg.playerId, msg.name);
      } else if (msg.type === 'player:held_changed') {
        this.callbacks.onPlayerHeldChanged(msg.playerId, msg.heldItem);
      } else if (msg.type === 'player:stats_updated') {
        this.callbacks.onPlayerStatsUpdated(msg.stats);
      } else if (msg.type === 'combat:swung') {
        this.callbacks.onCombatSwung(msg);
      } else if (msg.type === 'combat:hit') {
        this.callbacks.onCombatHit(msg);
      } else if (msg.type === 'world:fruit_plucked') {
        this.callbacks.onFruitPlucked(msg.treeId, msg.readyAtMs, msg.playerId, msg.fruitKind);
      } else if (msg.type === 'world:potato_picked') {
        this.callbacks.onPotatoPicked(msg.plantId, msg.readyAtMs, msg.playerId);
      } else if (msg.type === 'world:item_dropped') {
        this.callbacks.onItemDropped(msg.item, msg.playerId);
      } else if (msg.type === 'world:item_removed') {
        this.callbacks.onItemRemoved(msg.itemId, msg.playerId);
      } else if (msg.type === 'player:meowed') {
        this.callbacks.onPlayerMeowed(msg.playerId, msg.pos, msg.voice, msg.gender, msg.patternSeed);
      } else if (msg.type === 'chat:message') {
        this.callbacks.onChatMessage(msg.message);
      } else if (msg.type === 'yarn:updated') {
        this.callbacks.onYarnUpdated(msg.ball);
      } else if (msg.type === 'friend:list') {
        this.callbacks.onFriendList(msg.friends);
      } else if (msg.type === 'player:teleport_target') {
        this.callbacks.onTeleportTarget(msg);
      } else if (msg.type === 'playground:seesaw_updated') {
        this.callbacks.onSeesawUpdated(msg.seesaw);
      } else if (msg.type === 'playground:swing_updated') {
        this.callbacks.onSwingUpdated(msg.swing);
      } else if (msg.type === 'playground:seat_result') {
        this.callbacks.onPlaygroundSeatResult(msg);
      } else if (msg.type === 'ship:updated') {
        this.callbacks.onShipUpdated(msg.ship);
      } else if (msg.type === 'ship:seat_result') {
        this.callbacks.onShipSeatResult(msg);
      } else if (msg.type === 'house:updated') {
        this.callbacks.onHouseUpdated(msg.house);
      } else if (msg.type === 'player:house_keys_updated') {
        this.callbacks.onHouseKeysUpdated(msg.houseKeys);
      } else if (msg.type === 'unicorn:sync') {
        this.callbacks.onUnicornsSync?.(msg.unicorns);
      } else if (msg.type === 'unicorn:born') {
        this.callbacks.onUnicornBorn?.(msg);
      } else if (msg.type === 'unicorn:voice') {
        this.callbacks.onUnicornVoice?.(msg.unicornId, msg.kind);
      } else if (msg.type === 'unicorn:mount_result') {
        this.callbacks.onUnicornMountResult?.(msg);
      }
    };

    ws.onclose = (event) => {
      this.callbacks.onConnectionChange(false);
      this.ws = null;
      if (event.code === 4001) {
        this.closedByUser = true;
        this.callbacks.onSessionReplaced?.();
        return;
      }
      if (!this.closedByUser) {
        const delay = Math.min(15000, 800 * Math.pow(1.6, this.reconnectAttempt));
        this.reconnectAttempt++;
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), delay);
      }
    };

    ws.onerror = () => {
      // handled by onclose auto-reconnect
    };
  }

  private send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public sendMove(payload: {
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
  }): void {
    this.send({ type: 'player:move', ...payload });
  }

  public requestRoster(): void {
    this.send({ type: 'player:request_roster' });
  }

  public sendScratch(dir: Vec3Tuple): void {
    this.send({ type: 'combat:scratch', dir });
  }

  public sendMeow(pos: Vec3Tuple): void {
    this.send({ type: 'player:meow', pos });
  }

  public selectGender(gender: CatGender, preserveName?: string): void {
    this.send(
      preserveName
        ? { type: 'player:select_gender', gender, preserveName }
        : { type: 'player:select_gender', gender },
    );
  }

  public rename(name: string): void {
    this.send({ type: 'player:rename', name });
  }

  public sendChat(text: string): void {
    this.send({ type: 'player:chat', text });
  }

  public sendYarnPush(id: number, pos: Vec3Tuple, vel: Vec3Tuple, quat: QuatTuple): void {
    this.send({ type: 'yarn:push', id, pos, vel, quat });
  }

  public addFriend(friendId: string): void {
    this.send({ type: 'friend:add', friendId });
  }

  public restoreFriendsBackup(friends: FriendEntry[]): void {
    if (friends.length === 0) return;
    this.send({ type: 'friend:restore_backup', friends });
  }

  public teleportToPlayer(targetId: string): void {
    this.send({ type: 'player:teleport_to', targetId });
  }

  public pluckFruit(treeId: number, fruitKind: FruitKind): void {
    this.send({ type: 'world:pluck_fruit', treeId, fruitKind });
  }

  public pickPotato(plantId: number): void {
    this.send({ type: 'world:pick_potato', plantId });
  }

  public dropItem(pos: Vec3Tuple): void {
    this.send({ type: 'world:drop_item', pos });
  }

  public eatItem(): void {
    this.send({ type: 'world:eat_item' });
  }

  public pickupDroppedItem(itemId: string): void {
    this.send({ type: 'world:pickup_dropped', itemId });
  }

  public syncStats(stats: CatStats): void {
    this.send({ type: 'player:sync_stats', stats });
  }

  public sitSeesaw(seesawId: number, side: 'A' | 'B'): void {
    this.send({ type: 'playground:seesaw_sit', seesawId, side });
  }

  public leaveSeesaw(): void {
    this.send({ type: 'playground:seesaw_leave' });
  }

  public rockSeesaw(): void {
    this.send({ type: 'playground:seesaw_rock' });
  }

  public sitSwing(swingId: number, level: 0 | 1 | 2): void {
    this.send({ type: 'playground:swing_sit', swingId, level });
  }

  public pumpSwing(): void {
    this.send({ type: 'playground:swing_pump' });
  }

  public leaveSwing(): void {
    this.send({ type: 'playground:swing_leave' });
  }

  public sitShip(shipId: number, seatIdx: number): void {
    this.send({ type: 'ship:sit', shipId, seatIdx });
  }

  public leaveShip(): void {
    this.send({ type: 'ship:leave' });
  }

  public sendShipUpdate(payload: {
    shipId: number;
    pos: Vec3Tuple;
    quat: QuatTuple;
    vel: Vec3Tuple;
    thrustUp: boolean;
    thrustDown: boolean;
    isInSpace: boolean;
  }): void {
    this.send({ type: 'ship:update', ...payload });
  }

  public toggleHouseDoor(houseId: number, door: 'front' | 'left' | 'right'): void {
    this.send({ type: 'house:door_toggle', houseId, door });
  }

  public toggleHouseLock(houseId: number, isInside = false): void {
    this.send({ type: 'house:lock_toggle', houseId, isInside });
  }

  public takeHouseKey(houseId: number): void {
    this.send({ type: 'house:take_key', houseId });
  }

  public returnHouseKey(houseId: number): void {
    this.send({ type: 'house:return_key', houseId });
  }

  public mountUnicorn(unicornId: string): void {
    this.send({ type: 'unicorn:mount', unicornId });
  }

  public dismountUnicorn(): void {
    this.send({ type: 'unicorn:dismount' });
  }

  public sendUnicornRideInput(payload: {
    unicornId: string;
    pos: Vec3Tuple;
    dir: Vec3Tuple;
    yaw: number;
    speed: number;
    behavior: 'idle' | 'walk' | 'trot';
  }): void {
    this.send({ type: 'unicorn:ride_input', ...payload });
  }

  public sendSaveBeacon(
    pos: Vec3Tuple,
    quat: QuatTuple,
    stats?: CatStats,
    friends?: FriendEntry[],
  ): void {
    try {
      const payload = JSON.stringify({
        playerId: this.playerId,
        pos,
        quat,
        ...(stats ? { stats } : {}),
        ...(friends ? { friends } : {}),
      });
      if (navigator.sendBeacon) {
        const blob = new Blob([payload], { type: 'application/json' });
        navigator.sendBeacon('/api/save', blob);
      } else {
        fetch('/api/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  public disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
  }
}
