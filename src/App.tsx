import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudSun,
  DoorOpen,
  Footprints,
  Heart,
  Home,
  KeyRound,
  Lock,
  MessageCircle,
  Minus,
  Moon,
  Navigation,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Smile,
  Sparkles,
  Sun,
  Unlock,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  ArrowUp,
  Zap,
} from 'lucide-react';
import { PlanetGameEngine, type HudSnapshot, type ShipSeatScreenPrompt } from './game/planetEngine';
import type { CatTailStyle, EmoteType, FurPattern, SurfaceType } from './shared/types';

const TAIL_LABELS: Record<CatTailStyle, string> = {
  long_whip: 'Larga y fina',
  plume: 'Esponjosa (pluma)',
  lynx_bob: 'Corta de lince',
  curled_sabre: 'Curva sable',
  slender_tuft: 'Fina con mechón',
};

const PATTERN_LABELS: Record<FurPattern, string> = {
  solid: 'Pelaje liso',
  bicolor: 'Bicolor',
  tabby: 'Atigrado',
  calico: 'Calicó',
  siamese: 'Siamés',
  tuxedo: 'Esmoquin',
  dappled: 'Moteado',
};

const SURFACE_LABELS: Record<SurfaceType, string> = {
  dirt: 'Tierra',
  grass: 'Pasto',
  rock: 'Roca',
  water: 'Agua',
  wood: 'Madera',
  trampoline: 'Cama elástica',
  tile: 'Piso',
};

const CONTOUR_LABELS: Record<string, string> = {
  arch: 'Suave en arco',
  rise: 'Ascendente',
  dipRise: 'Ondulado',
  gentle: 'Tranquilo',
};

const INITIAL_HUD: HudSnapshot = {
  connected: false,
  onlineCount: 1,
  selfDNA: null,
  needsGenderChoice: false,
  phaseLabel: 'Día',
  cloudLabel: 'Parcial',
  seasonLabel: 'Primavera',
  isNight: false,
  isRunning: false,
  isRagdoll: false,
  isClimbingTree: false,
  isFainted: false,
  faintSecondsLeft: 0,
  soundEnabled: true,
  surface: 'dirt',
  currentPlanet: 'main',
  ageText: '1 seg',
  lifeStageLabel: 'Adulto',
  growthScale: 1,
  stats: {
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
  },
  heldItem: null,
  interactPrompt: null,
  houseUI: null,
  playgroundUI: {
    ridingSeesaw: null,
    ridingSwing: null,
    isSliding: false,
    nearbySeesaw: null,
    nearbySwing: null,
    nearbySlide: null,
    ridingShip: null,
    nearbyShip: null,
  },
  friends: [],
  nearbyPlayers: [],
  chatMessages: [],
  lastSavedAt: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PlanetGameEngine | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const joystickRef = useRef<HTMLDivElement | null>(null);
  const joystickStickRef = useRef<HTMLDivElement | null>(null);
  const joystickTouchIdRef = useRef<number | null>(null);
  const seatBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [dockOpen, setDockOpen] = useState(true);
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const showToast = (msg: string) => {
      setToast(msg);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
    };

    const handleShipSeatPrompts = (prompts: ShipSeatScreenPrompt[]) => {
      const refs = seatBtnRefs.current;
      const seen = new Set<number>();
      for (const p of prompts) {
        seen.add(p.seatIdx);
        const btn = refs[p.seatIdx];
        if (!btn) continue;
        if (p.onScreen) {
          btn.style.display = 'inline-flex';
          btn.style.transform = `translate3d(${p.screenX.toFixed(1)}px, ${p.screenY.toFixed(1)}px, 0) translate(-50%, -100%)`;
        } else {
          btn.style.display = 'none';
        }
      }
      for (const key in refs) {
        const idx = Number(key);
        if (!seen.has(idx) && refs[idx]) {
          refs[idx]!.style.display = 'none';
        }
      }
    };

    const engine = new PlanetGameEngine(
      el,
      (snapshot) => setHud(snapshot),
      showToast,
      handleShipSeatPrompts,
    );
    engineRef.current = engine;

    const handleToggleHudKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleToggleHudKey);

    return () => {
      window.removeEventListener('keydown', handleToggleHudKey);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (chatOpen && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [hud.chatMessages, chatOpen]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    engineRef.current?.sendChat(chatInput);
    setChatInput('');
  };

  const handleEmote = (emote: EmoteType) => {
    engineRef.current?.triggerEmote(emote);
    setEmotesOpen(false);
  };

  const updateJoystickFromTouch = (touch: React.Touch) => {
    const zone = joystickRef.current;
    const stick = joystickStickRef.current;
    if (!zone || !stick) return;
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const maxR = rect.width * 0.42;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    stick.style.transform = `translate(${dx}px, ${dy}px)`;
    engineRef.current?.setJoystick(dx / maxR, dy / maxR);
  };

  const handleJoystickStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    if (!t) return;
    joystickTouchIdRef.current = t.identifier;
    updateJoystickFromTouch(t);
  };

  const handleJoystickMove = (e: React.TouchEvent) => {
    if (joystickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joystickTouchIdRef.current) {
        updateJoystickFromTouch(t);
      }
    }
  };

  const handleJoystickEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joystickTouchIdRef.current) {
        joystickTouchIdRef.current = null;
        if (joystickStickRef.current) {
          joystickStickRef.current.style.transform = 'translate(0px, 0px)';
        }
        engineRef.current?.setJoystick(0, 0);
      }
    }
  };

  const timeIcon = hud.isNight ? (
    <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
  ) : hud.cloudLabel === 'Nublado' ? (
    <Cloud className="w-3.5 h-3.5 text-slate-300 shrink-0" />
  ) : hud.cloudLabel === 'Parcial' ? (
    <CloudSun className="w-3.5 h-3.5 text-amber-200 shrink-0" />
  ) : (
    <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
  );

  const savedLabel = hud.lastSavedAt
    ? new Date(hud.lastSavedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    : 'Sincronizando';

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={mountRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
      />

      {/* Floating 3D-projected per-seat buttons (Subir / Conducir) on unoccupied ship seats */}
      {hud.playgroundUI.nearbyShip &&
        hud.playgroundUI.nearbyShip.availableSeats.length > 0 &&
        !hud.playgroundUI.ridingShip &&
        !hud.playgroundUI.ridingSeesaw &&
        !hud.playgroundUI.ridingSwing &&
        !hud.playgroundUI.isSliding &&
        !hud.isClimbingTree &&
        !hud.isFainted && (
          <div className="fixed inset-0 pointer-events-none z-15 overflow-hidden">
            {hud.playgroundUI.nearbyShip.availableSeats.map((seat) => {
              const shipId = hud.playgroundUI.nearbyShip!.id;
              return (
                <button
                  key={`${shipId}-${seat.seatIdx}`}
                  ref={(node) => {
                    seatBtnRefs.current[seat.seatIdx] = node;
                  }}
                  type="button"
                  onClick={() => engineRef.current?.sitShipSeat(seat.seatIdx, shipId)}
                  style={{ display: 'none', left: 0, top: 0 }}
                  className={`pointer-events-auto fixed items-center justify-center rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg whitespace-nowrap cursor-pointer transition-colors ${
                    seat.isDriver
                      ? seat.isClosest
                        ? 'bg-rose-700/95 hover:bg-rose-600 border border-amber-200/85 ring-2 ring-amber-300/45'
                        : 'bg-rose-800/90 hover:bg-rose-700 border border-amber-200/55'
                      : seat.isClosest
                        ? 'bg-pink-700/95 hover:bg-pink-600 border border-pink-100/90 ring-2 ring-pink-300/45'
                        : 'bg-pink-900/90 hover:bg-pink-700 border border-pink-300/45'
                  }`}
                >
                  {seat.label}
                </button>
              );
            })}
          </div>
        )}

      {/* Top HUD Bar — Minimal, unboxed metadata, unobstructed viewport */}
      <header className="absolute top-3 left-3 right-3 flex items-center justify-between gap-3 pointer-events-none z-10">
        <div className="hud-surface px-4 py-2 rounded-2xl pointer-events-auto shadow-lg">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-sm sm:text-base tracking-tight text-white whitespace-nowrap">
              Planeta Gatuno
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-200 mt-0.5 tabular-nums whitespace-nowrap">
            <span>{hud.connected ? `${hud.onlineCount} en línea` : 'Modo local'}</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="inline-flex items-center gap-1">
              {timeIcon}
              <span>{hud.phaseLabel}</span>
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="text-amber-100/95">{hud.seasonLabel}</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span>{hud.cloudLabel}</span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-400">·</span>
            <span className="hidden sm:inline text-slate-300">{SURFACE_LABELS[hud.surface]}</span>
          </div>
          {hud.selfDNA && (
            <div className="flex items-center gap-2.5 text-[10px] sm:text-[11px] text-slate-200 mt-1 tabular-nums whitespace-nowrap">
              <span className="text-amber-100/95">
                {hud.lifeStageLabel} · {hud.ageText}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="text-slate-300">E</span>
                <span className="w-12 h-1.5 rounded-full bg-white/15 overflow-hidden block">
                  <span
                    className="h-full bg-emerald-400 block transition-[width] duration-300"
                    style={{ width: `${Math.round(hud.stats.energy)}%` }}
                  />
                </span>
              </span>
              <span className="text-rose-200/95">Fza {hud.stats.strength.toFixed(1)}</span>
              {hud.currentPlanet === 'ember' && (
                <span className="text-amber-300/95">
                  Solis {Math.round(hud.stats.solisAdaptation ?? 0)}%
                </span>
              )}
              {((hud.stats.hp ?? 100) < 100 || hud.isFainted) && (
                <span className="inline-flex items-center gap-1">
                  <span className="text-red-300">S</span>
                  <span className="w-12 h-1.5 rounded-full bg-white/15 overflow-hidden block">
                    <span
                      className="h-full bg-red-400 block transition-[width] duration-300"
                      style={{ width: `${Math.round(hud.stats.hp ?? 100)}%` }}
                    />
                  </span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right compact utility controls */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="hidden sm:flex items-center hud-surface rounded-xl p-1 shadow-lg">
            <button
              type="button"
              onClick={() => engineRef.current?.zoomCamera(1.8)}
              title="Alejar cámara"
              aria-label="Alejar cámara"
              className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.zoomCamera(-1.8)}
              title="Acercar cámara"
              aria-label="Acercar cámara"
              className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => engineRef.current?.returnToSpawn()}
            title="Volver al inicio"
            className="hud-surface hover:bg-white/20 px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 text-rose-200 shrink-0" />
            <span>Volver al inicio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setFriendsOpen(false);
            }}
            className="hud-surface hover:bg-white/20 px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2 shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hud.selfDNA && (
              <span
                className="w-3 h-3 rounded-full border border-white/60 shrink-0"
                style={{ backgroundColor: hud.selfDNA.colors.primary }}
              />
            )}
            <span className="hidden sm:inline">{hud.selfDNA ? hud.selfDNA.name : 'Mi gato'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFriendsOpen((v) => {
                const next = !v;
                if (next) engineRef.current?.refreshOnlinePlayers();
                return next;
              });
              setProfileOpen(false);
            }}
            className="hud-surface hover:bg-white/20 px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-4 h-4 text-rose-200" />
            <span className="hidden sm:inline">Amigos ({hud.onlineCount})</span>
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.toggleSound()}
            title={hud.soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
            aria-label={hud.soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
            className="hud-surface hover:bg-white/20 p-2 rounded-xl shadow-lg transition-colors cursor-pointer"
          >
            {hud.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-rose-200" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
          </button>
        </div>
      </header>

      {/* Brief subtle toast notification */}
      {toast && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 hud-surface px-4 py-2 rounded-xl text-xs font-medium text-white shadow-xl pointer-events-none z-40 whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* Emotes Popover above Bottom Dock */}
      {emotesOpen && dockOpen && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 hud-surface rounded-2xl p-2 shadow-2xl z-20 flex items-center gap-1.5">
          {(
            [
              { id: 'dance', label: 'Bailar' },
              { id: 'purr', label: 'Ronronear' },
              { id: 'spin', label: 'Girar' },
              { id: 'sleep', label: 'Dormir' },
            ] as Array<{ id: EmoteType; label: string }>
          ).map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => handleEmote(em.id)}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-white/10 hover:bg-rose-400/35 text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              {em.label}
            </button>
          ))}
        </div>
      )}

      {/* Fainted slow recovery indicator */}
      {hud.isFainted && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-20 hud-surface px-4 py-2 rounded-xl text-xs font-medium text-amber-200 border border-amber-300/30 shadow-xl pointer-events-none whitespace-nowrap tabular-nums">
          Desmayado · recuperándote ({hud.faintSecondsLeft}s)
        </div>
      )}

      {/* Seesaw imbalance exact status message */}
      {hud.playgroundUI.ridingSeesaw?.statusMessage && !hud.isFainted && (
        <div
          role="status"
          className="fixed bottom-44 left-1/2 -translate-x-1/2 z-30 hud-surface px-4 py-2 rounded-xl text-xs font-semibold text-amber-100 border border-amber-300/45 shadow-xl pointer-events-none whitespace-nowrap"
        >
          {hud.playgroundUI.ridingSeesaw.statusMessage}
        </div>
      )}

      {/* Contextual Hover-Ship Controls (Subir / Conducir / Vuelo / Salir) */}
      {(hud.playgroundUI.ridingShip || hud.playgroundUI.nearbyShip) &&
        !hud.playgroundUI.ridingSeesaw &&
        !hud.playgroundUI.ridingSwing &&
        !hud.playgroundUI.isSliding &&
        !hud.isClimbingTree &&
        !hud.isFainted && (
          <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[94vw]">
            {hud.playgroundUI.ridingShip?.isDriver && (
              <div className="hud-surface px-3 py-1 rounded-lg text-[11px] font-medium text-pink-100 border border-pink-400/35 shadow-lg pointer-events-none whitespace-nowrap">
                {hud.playgroundUI.ridingShip.isInSpace
                  ? `En el espacio · ${hud.playgroundUI.ridingShip.altitude} m`
                  : `Altura: ${hud.playgroundUI.ridingShip.altitude} m`}
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap justify-center">
              {hud.playgroundUI.ridingShip ? (
                hud.playgroundUI.ridingShip.isDriver ? (
                  <>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        engineRef.current?.setShipThrustUp(true);
                      }}
                      onPointerUp={() => engineRef.current?.setShipThrustUp(false)}
                      onPointerCancel={() => engineRef.current?.setShipThrustUp(false)}
                      onPointerLeave={() => engineRef.current?.setShipThrustUp(false)}
                      onContextMenu={(e) => e.preventDefault()}
                      className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-pink-700/95 hover:bg-pink-600 active:bg-pink-500 text-white border border-pink-300/45 shadow-xl transition-colors whitespace-nowrap select-none touch-none cursor-pointer"
                    >
                      Subir
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        engineRef.current?.setShipThrustDown(true);
                      }}
                      onPointerUp={() => engineRef.current?.setShipThrustDown(false)}
                      onPointerCancel={() => engineRef.current?.setShipThrustDown(false)}
                      onPointerLeave={() => engineRef.current?.setShipThrustDown(false)}
                      onContextMenu={(e) => e.preventDefault()}
                      className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-rose-900/95 hover:bg-rose-800 active:bg-rose-700 text-white border border-rose-300/40 shadow-xl transition-colors whitespace-nowrap select-none touch-none cursor-pointer"
                    >
                      Bajar
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.leaveShip()}
                      className="hud-surface hover:bg-white/25 px-4 py-2.5 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Salir
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.leaveShip()}
                    className="hud-surface hover:bg-white/25 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Bajar
                  </button>
                )
              ) : (
                hud.playgroundUI.nearbyShip && (
                  <>
                    {hud.playgroundUI.nearbyShip.closestPassengerSeat !== null && (
                      <button
                        type="button"
                        onClick={() => engineRef.current?.sitShipPassenger()}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-pink-800/95 hover:bg-pink-700 text-white border border-pink-300/45 shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Subir
                      </button>
                    )}
                    {hud.playgroundUI.nearbyShip.driverAvailable && (
                      <button
                        type="button"
                        onClick={() => engineRef.current?.sitShipDriver()}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-700/95 hover:bg-rose-600 text-white border border-rose-200/45 shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Conducir
                      </button>
                    )}
                  </>
                )
              )}
            </div>
          </div>
        )}

      {/* Contextual Playground Controls (Sube y baja / Columpios / Toboganes) */}
      {(hud.playgroundUI.ridingSeesaw ||
        hud.playgroundUI.ridingSwing ||
        hud.playgroundUI.nearbySeesaw ||
        hud.playgroundUI.nearbySwing ||
        hud.playgroundUI.nearbySlide) &&
        !hud.playgroundUI.ridingShip &&
        !hud.playgroundUI.isSliding &&
        !hud.isClimbingTree &&
        !hud.isFainted && (
          <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 flex-wrap justify-center max-w-[94vw]">
            {hud.playgroundUI.ridingSeesaw && (
              <>
                <button
                  type="button"
                  onClick={() => engineRef.current?.rockSeesaw()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600/90 hover:bg-amber-500 text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Balancear
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.leaveSeesaw()}
                  className="hud-surface hover:bg-white/25 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Bajar
                </button>
              </>
            )}

            {hud.playgroundUI.ridingSwing && (
              <>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    engineRef.current?.setSwingPumpHeld(true);
                  }}
                  onPointerUp={() => engineRef.current?.setSwingPumpHeld(false)}
                  onPointerCancel={() => engineRef.current?.setSwingPumpHeld(false)}
                  onPointerLeave={() => engineRef.current?.setSwingPumpHeld(false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-pink-600/95 hover:bg-pink-500 active:bg-pink-400 active:scale-95 text-white border border-pink-200/45 shadow-xl transition-all whitespace-nowrap select-none touch-none cursor-pointer"
                >
                  Columpiar
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.leaveSwing()}
                  className="hud-surface hover:bg-white/25 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Bajar
                </button>
              </>
            )}

            {!hud.playgroundUI.ridingSeesaw && !hud.playgroundUI.ridingSwing && (
              <>
                {hud.playgroundUI.nearbySeesaw && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.sitNearestSeesaw()}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600/90 hover:bg-amber-500 text-white border border-amber-300/40 shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Subir · Sube y baja
                  </button>
                )}

                {hud.playgroundUI.nearbySwing &&
                  hud.playgroundUI.nearbySwing.availableLevels.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => engineRef.current?.sitSwingLevel(lvl)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-pink-700/90 hover:bg-pink-600 text-white border border-pink-300/40 shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Columpio · Nv. {lvl + 1}
                    </button>
                  ))}

                {hud.playgroundUI.nearbySlide && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startSlide()}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-700/90 hover:bg-rose-600 text-white border border-rose-300/40 shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {hud.playgroundUI.nearbySlide.kind === 'curved' ? 'Deslizar · Curvo' : 'Deslizar · Recto'}
                  </button>
                )}
              </>
            )}
          </div>
        )}

      {/* Contextual Foraging Actions (Quitar / Recoger / Comer / Soltar) */}
      {(hud.interactPrompt || hud.heldItem) &&
        !hud.isClimbingTree &&
        !hud.isFainted &&
        !hud.playgroundUI.ridingShip &&
        !hud.playgroundUI.ridingSeesaw &&
        !hud.playgroundUI.ridingSwing &&
        !hud.playgroundUI.isSliding && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 ${
              hud.playgroundUI.nearbyShip ||
              hud.playgroundUI.nearbySeesaw ||
              hud.playgroundUI.nearbySwing ||
              hud.playgroundUI.nearbySlide
                ? 'bottom-44'
                : 'bottom-32'
            }`}
          >
            {hud.interactPrompt && !hud.heldItem && (
              <button
                type="button"
                onClick={() => engineRef.current?.triggerInteract()}
                className="hud-surface hover:bg-emerald-500/40 px-4 py-2 rounded-xl text-xs font-semibold text-white border border-emerald-300/40 shadow-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                {hud.interactPrompt.label} {hud.interactPrompt.itemName}
                <span className="ml-1.5 text-[10px] text-slate-300">[E]</span>
              </button>
            )}
            {hud.heldItem && (
              <>
                <button
                  type="button"
                  onClick={() => engineRef.current?.eatHeldItem()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600/90 hover:bg-emerald-500 text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Comer {hud.heldItem.itemType === 'potato' ? 'papa' : 'fruta'}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.dropHeldItem()}
                  className="hud-surface hover:bg-white/25 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Soltar
                </button>
              </>
            )}
          </div>
        )}

      {/* Nearby Solis Unicorn Info Card + Mount Button */}
      {hud.nearbyUnicorn && !hud.playgroundUI.ridingShip && !hud.ridingUnicorn && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <div className="hud-surface px-4 py-2 rounded-2xl shadow-xl text-white flex items-center gap-3 max-w-[92vw]">
            <span
              className="w-4 h-4 rounded-full border border-white/60 shrink-0"
              style={{
                background: `linear-gradient(135deg, ${hud.nearbyUnicorn.coatColor} 50%, ${hud.nearbyUnicorn.maneColor} 50%)`,
              }}
            />
            <div className="flex flex-col leading-tight">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <span>{hud.nearbyUnicorn.name}</span>
                <span className="text-xs text-white/80">
                  {hud.nearbyUnicorn.gender === 'male' ? '♂' : '♀'} · {hud.nearbyUnicorn.stage}
                </span>
                {hud.nearbyUnicorn.isTwin && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-300/25 text-amber-100">
                    Gemelo
                  </span>
                )}
              </div>
              <div className="text-[11px] text-white/80 flex flex-wrap gap-x-2">
                {hud.nearbyUnicorn.growthPct < 100 && (
                  <span>Crecimiento: {hud.nearbyUnicorn.growthPct}%</span>
                )}
                {hud.nearbyUnicorn.isPregnant && (
                  <span className="text-pink-200 font-medium">
                    Embarazo: {hud.nearbyUnicorn.pregnancyPct}% ({hud.nearbyUnicorn.hoursUntilBirth}h rest.)
                  </span>
                )}
                {hud.nearbyUnicorn.motherName && hud.nearbyUnicorn.fatherName && (
                  <span>Padres: {hud.nearbyUnicorn.motherName} & {hud.nearbyUnicorn.fatherName}</span>
                )}
                {hud.nearbyUnicorn.offspringCount > 0 && (
                  <span>Crías: {hud.nearbyUnicorn.offspringCount}</span>
                )}
              </div>
            </div>
            {hud.nearbyUnicorn.canMount && (
              <button
                type="button"
                onClick={() => engineRef.current?.mountNearestUnicorn()}
                className="ml-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/90 hover:bg-amber-400 active:scale-95 text-slate-950 shadow-lg transition-all whitespace-nowrap cursor-pointer"
              >
                Montar <span className="ml-0.5 text-[10px] opacity-75">[E]</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active Unicorn Riding Controls */}
      {hud.ridingUnicorn && !hud.playgroundUI.ridingShip && !hud.isFainted && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 flex-wrap justify-center max-w-[94vw]">
          <div className="hud-surface px-3 py-2 rounded-xl text-xs font-semibold text-amber-100 whitespace-nowrap">
            Montando a {hud.ridingUnicorn.name} {hud.ridingUnicorn.gender === 'male' ? '♂' : '♀'}
          </div>
          <button
            type="button"
            onClick={() => engineRef.current?.callUnicornVoice()}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500/90 hover:bg-amber-400 text-slate-950 shadow-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            Voz
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.dismountUnicorn()}
            className="hud-surface hover:bg-white/25 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            Bajar
          </button>
        </div>
      )}

      {/* House Interactions (Doors: Abrir/Cerrar/Con seguro, Interior Latch: Poner seguro/Quitar seguro, Key: Tomar/Dejar llave) */}
      {hud.houseUI &&
        !hud.isClimbingTree &&
        !hud.isFainted &&
        !hud.isRagdoll &&
        !hud.playgroundUI.ridingShip &&
        !hud.playgroundUI.ridingSeesaw &&
        !hud.playgroundUI.ridingSwing &&
        !hud.playgroundUI.isSliding && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 max-w-[92vw] ${
              hud.interactPrompt || hud.heldItem
                ? 'bottom-44'
                : hud.playgroundUI.nearbyShip ||
                    hud.playgroundUI.nearbySeesaw ||
                    hud.playgroundUI.nearbySwing ||
                    hud.playgroundUI.nearbySlide
                  ? 'bottom-44'
                  : 'bottom-32'
            }`}
          >
            {hud.houseUI.nearDoor && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleHouseDoor(hud.houseUI!.houseId, hud.houseUI!.nearDoor!.door)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                  hud.houseUI.nearDoor.canToggle
                    ? 'hud-surface hover:bg-purple-500/45 border-purple-200/40'
                    : 'bg-rose-950/85 hover:bg-rose-900/90 border-rose-400/50 text-rose-100'
                }`}
              >
                {hud.houseUI.nearDoor.canToggle ? (
                  <DoorOpen className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                {hud.houseUI.nearDoor.actionLabel}
              </button>
            )}
            {hud.houseUI.canToggleLock && (
              <button
                type="button"
                onClick={() => engineRef.current?.toggleHouseLock(hud.houseUI!.houseId)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                  hud.houseUI.frontLocked
                    ? 'bg-amber-600/90 hover:bg-amber-500 border-amber-300/60'
                    : 'hud-surface hover:bg-amber-500/40 border-amber-200/40'
                }`}
              >
                {hud.houseUI.frontLocked ? (
                  <Unlock className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                {hud.houseUI.frontLocked ? 'Quitar seguro' : 'Poner seguro'}
              </button>
            )}
            {hud.houseUI.nearKeyHook && (
              hud.houseUI.keyTakenByOther ? (
                <div className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 shadow-xl whitespace-nowrap flex items-center gap-1.5 border border-white/15 bg-slate-900/75">
                  <KeyRound className="w-3.5 h-3.5 opacity-60" />
                  Llave tomada
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (hud.houseUI!.ownsKey) {
                      engineRef.current?.returnHouseKey(hud.houseUI!.houseId);
                    } else {
                      engineRef.current?.takeHouseKey(hud.houseUI!.houseId);
                    }
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xl transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                    hud.houseUI.ownsKey
                      ? 'hud-surface hover:bg-white/25 border-yellow-200/40'
                      : 'bg-yellow-600/90 hover:bg-yellow-500 border-yellow-200/60'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {hud.houseUI.ownsKey ? 'Dejar llave' : 'Tomar'}
                </button>
              )
            )}
          </div>
        )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[96vw]">
        <button
          type="button"
          onClick={() => {
            setDockOpen((prev) => !prev);
            setEmotesOpen(false);
          }}
          className="hud-surface hover:bg-white/20 px-3 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 shadow transition-colors cursor-pointer"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Ocultar</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Controles</span>
            </>
          )}
        </button>

        {dockOpen && (
          <>
            <nav className="hud-surface px-2 py-2 rounded-2xl shadow-2xl flex items-center gap-1.5 overflow-x-auto max-w-[94vw]">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleRun()}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hud.isRunning
                    ? 'bg-rose-400/35 text-white border border-rose-300/40'
                    : 'hover:bg-white/12 text-slate-100'
                }`}
              >
                <Footprints className="w-4 h-4" />
                <span>{hud.isRunning ? 'Correr' : 'Caminar'}</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.triggerJump()}
                className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-rose-500/85 hover:bg-rose-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
                <span>Saltar</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.triggerMeow()}
                className="px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 hover:bg-white/12 text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-200" />
                <span>Miau</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.triggerScratch()}
                disabled={hud.isFainted || hud.isClimbingTree}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-amber-600/80 hover:bg-amber-500 disabled:opacity-40 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Zap className="w-4 h-4" />
                <span>Rajuñar</span>
              </button>

              <button
                type="button"
                onClick={() => setEmotesOpen((v) => !v)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  emotesOpen ? 'bg-white/20 text-white' : 'hover:bg-white/12 text-slate-100'
                }`}
              >
                <Smile className="w-4 h-4" />
                <span>Gestos</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleRagdoll()}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hud.isRagdoll
                    ? 'bg-indigo-400/40 text-white border border-indigo-300/40'
                    : 'hover:bg-white/12 text-slate-100'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>{hud.isRagdoll ? 'Levantar' : 'Muñeca'}</span>
              </button>

              <button
                type="button"
                onClick={() => setChatOpen((v) => !v)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  chatOpen ? 'bg-white/20 text-white' : 'hover:bg-white/12 text-slate-100'
                }`}
              >
                <MessageCircle className="w-4 h-4" />
                <span>Chat</span>
              </button>
            </nav>

            <p className="hidden md:block text-[11px] text-white/80 drop-shadow-sm pointer-events-none">
              WASD mover · Arrastra girar · Espacio saltar · F rajuñar · E quitar/recoger · M miau · R muñeca
            </p>
          </>
        )}
      </div>

      {/* Mobile Touch Joystick */}
      <div
        ref={joystickRef}
        onTouchStart={handleJoystickStart}
        onTouchMove={handleJoystickMove}
        onTouchEnd={handleJoystickEnd}
        onTouchCancel={handleJoystickEnd}
        className="md:hidden fixed bottom-24 left-4 w-24 h-24 rounded-full border border-white/30 bg-black/25 flex items-center justify-center z-10 touch-none"
      >
        <div
          ref={joystickStickRef}
          className="w-10 h-10 rounded-full bg-rose-300/80 shadow-md"
        />
      </div>

      {/* Real-time Multiplayer Chat Drawer */}
      {chatOpen && (
        <aside className="fixed bottom-24 left-3 w-80 max-w-[calc(100vw-24px)] h-72 hud-surface rounded-2xl p-3 shadow-2xl z-30 flex flex-col">
          <div className="flex items-center justify-between pb-2 border-b border-white/12">
            <span className="text-xs font-semibold text-white">Chat global</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Cerrar chat"
              className="p-1 rounded-lg hover:bg-white/15 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto custom-scroll py-2 space-y-2 text-xs">
            {hud.chatMessages.length === 0 ? (
              <p className="text-slate-400 italic text-center py-6">
                Todos los jugadores comparten este mismo planeta. ¡Saluda!
              </p>
            ) : (
              hud.chatMessages.map((msg) => (
                <div key={msg.id} className="leading-snug break-words">
                  <span className="font-semibold" style={{ color: msg.color }}>
                    {msg.author}:{' '}
                  </span>
                  <span className="text-slate-100">{msg.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSendChat} className="pt-2 border-t border-white/12 flex items-center gap-1.5">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              maxLength={140}
              placeholder="Escribe un mensaje…"
              className="flex-1 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-rose-300"
            />
            <button
              type="submit"
              aria-label="Enviar mensaje"
              className="bg-rose-500/85 hover:bg-rose-500 text-white p-2 rounded-xl transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </aside>
      )}

      {/* Read-only Permanent Cat Profile Card (Never Editable!) */}
      {profileOpen && hud.selfDNA && (
        <div
          className="fixed inset-0 bg-slate-950/45 flex items-center justify-center p-4 z-40"
          onClick={() => {
            setProfileOpen(false);
            setEditingName(false);
          }}
        >
          <div
            className="hud-surface-light w-full max-w-sm rounded-2xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                {editingName ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const ok = engineRef.current?.renameSelf(nameInput);
                      if (ok) setEditingName(false);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditingName(false);
                      }}
                      maxLength={18}
                      autoFocus
                      placeholder="Nombre de tu gato"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 focus:outline-none focus:border-rose-400"
                    />
                    <button
                      type="submit"
                      aria-label="Guardar nombre"
                      className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      aria-label="Cancelar edición"
                      className="p-1.5 rounded-lg hover:bg-slate-200/80 text-slate-500 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="font-display text-lg font-semibold text-slate-900 truncate">
                      {hud.selfDNA.name}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setNameInput(hud.selfDNA?.name ?? '');
                        setEditingName(true);
                      }}
                      title="Editar nombre"
                      aria-label="Editar nombre"
                      className="p-1 rounded-lg hover:bg-slate-200/80 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <p className="text-xs text-slate-500 mt-0.5">
                  Identidad única permanente · Guardado {savedLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setEditingName(false);
                }}
                aria-label="Cerrar ficha"
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {[
                { label: 'Pelaje', color: hud.selfDNA.colors.primary },
                { label: 'Vientre', color: hud.selfDNA.colors.secondary },
                { label: 'Marcas', color: hud.selfDNA.colors.marking },
                { label: 'Ojos', color: hud.selfDNA.colors.eyes },
              ].map((sw) => (
                <div key={sw.label} className="flex-1 text-center">
                  <div
                    className="h-7 rounded-lg border border-slate-300/60"
                    style={{ backgroundColor: sw.color }}
                  />
                  <span className="text-[11px] text-slate-500 mt-1 block">{sw.label}</span>
                </div>
              ))}
            </div>

            <div className="divide-y divide-slate-200/80 text-xs">
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Género</span>
                <span className="font-medium text-slate-800">
                  {hud.selfDNA.gender === 'male' ? 'Macho' : 'Hembra'}
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Edad / Etapa</span>
                <span className="font-medium text-slate-800">
                  {hud.ageText} · {hud.lifeStageLabel}
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Energía / Fuerza</span>
                <span className="font-medium text-slate-800">
                  {Math.round(hud.stats.energy)}% / {hud.stats.strength.toFixed(1)}
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Adaptación física</span>
                <span className="font-medium text-slate-800">
                  {Math.round(hud.stats.staminaAdaptation)}%
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Adaptación Solis</span>
                <span className="font-medium text-amber-700">
                  {Math.round(hud.stats.solisAdaptation ?? 0)}%
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Salud / Resistencia</span>
                <span className="font-medium text-slate-800">
                  {Math.round(hud.stats.hp ?? 100)}% / {(hud.stats.resistance ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Peleas</span>
                <span className="font-medium text-slate-800">{hud.stats.fightsCount ?? 0}</span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Distancia / Colinas / Saltos</span>
                <span className="font-medium text-slate-800">
                  {Math.round(hud.stats.distanceRunM)} m · {Math.round(hud.stats.hillClimbM)} m · {hud.stats.jumpsCount}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Patrón</span>
                <span className="font-medium text-slate-800">{PATTERN_LABELS[hud.selfDNA.pattern]}</span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Tono de maullido</span>
                <span className="font-medium text-slate-800">
                  {Math.round(hud.selfDNA.voice.basePitchHz)} Hz · {CONTOUR_LABELS[hud.selfDNA.voice.contourShape]}
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Parpadeo</span>
                <span className="font-medium text-slate-800">
                  Cada {hud.selfDNA.animation.blinkIntervalSec.toFixed(1)} s
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Forma de cola</span>
                <span className="font-medium text-slate-800">
                  {hud.selfDNA.morphology ? TAIL_LABELS[hud.selfDNA.morphology.tailStyle] : 'Clásica larga'}
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Complexión / Cola</span>
                <span className="font-medium text-slate-800">
                  {hud.selfDNA.proportions.build.toFixed(2)}× / {hud.selfDNA.proportions.tailLength.toFixed(2)}×
                </span>
              </div>
              <div className="py-2 flex justify-between tabular-nums">
                <span className="text-slate-500">Registro único</span>
                <span className="font-mono text-slate-700">#{hud.selfDNA.signatureHash.slice(0, 8)}</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              La forma, el pelaje, los gestos y la voz de este gato se asignaron al entrar y no pueden modificarse. Puedes editar su nombre cuando quieras y se guarda automáticamente.
            </p>

            <button
              type="button"
              onClick={() => engineRef.current?.previewOwnMeow()}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              Escuchar su maullido único
            </button>
          </div>
        </div>
      )}

      {/* Friends Modal */}
      {friendsOpen && (
        <div
          className="fixed inset-0 bg-slate-950/45 flex items-center justify-center p-4 z-40"
          onClick={() => setFriendsOpen(false)}
        >
          <div
            className="hud-surface-light w-full max-w-sm rounded-2xl p-5 shadow-2xl flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/80">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">Amigos</h2>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {hud.onlineCount} {hud.onlineCount === 1 ? 'gato en línea' : 'gatos en línea'} en este servidor
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFriendsOpen(false)}
                aria-label="Cerrar amigos"
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto custom-scroll py-3 space-y-4 text-xs">
              <div>
                <h3 className="font-semibold text-slate-700 mb-2">Guardados</h3>
                {hud.friends.length === 0 ? (
                  <p className="text-slate-400 italic">Todavía no has agregado amigos.</p>
                ) : (
                  <div className="space-y-1.5">
                    {hud.friends.map((fr) => {
                      const isOnline = hud.nearbyPlayers.some((np) => np.playerId === fr.playerId);
                      return (
                        <div key={fr.playerId} className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl bg-slate-100/80">
                          <span className="flex items-center gap-2 font-medium text-slate-800 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-slate-300"
                              style={{ backgroundColor: fr.primaryColor }}
                            />
                            <span className="truncate">{fr.name}</span>
                            <span className={`text-[10px] shrink-0 ${isOnline ? 'text-emerald-600 font-semibold' : 'text-slate-400'}`}>
                              {isOnline ? 'En línea' : 'Desconectado'}
                            </span>
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isOnline ? (
                              <button
                                type="button"
                                onClick={() => {
                                  engineRef.current?.teleportToPlayer(fr.playerId);
                                  setFriendsOpen(false);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                <Navigation className="w-3 h-3" />
                                Ir
                              </button>
                            ) : (
                              <Heart className="w-3.5 h-3.5 text-rose-400" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-semibold text-slate-700 mb-2">En línea ahora</h3>
                {hud.nearbyPlayers.length === 0 ? (
                  <p className="text-slate-400 italic">Eres el único gatito conectado en este momento.</p>
                ) : (
                  <div className="space-y-1.5">
                    {hud.nearbyPlayers.map((np) => {
                      const already = hud.friends.some((f) => f.playerId === np.playerId);
                      return (
                        <div key={np.playerId} className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl bg-slate-100/80">
                          <span className="flex items-center gap-2 font-medium text-slate-800 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-slate-300"
                              style={{ backgroundColor: np.primaryColor }}
                            />
                            <span className="truncate">{np.name}</span>
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                engineRef.current?.teleportToPlayer(np.playerId);
                                setFriendsOpen(false);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <Navigation className="w-3 h-3" />
                              Ir
                            </button>
                            {already ? (
                              <span className="text-[11px] text-slate-500 px-1">Amigo</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => engineRef.current?.addFriend(np.playerId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium cursor-pointer"
                              >
                                <UserPlus className="w-3 h-3" />
                                Agregar
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* First-Time Permanent Gender Selection Modal */}
      {hud.needsGenderChoice && hud.selfDNA && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50">
          <div className="hud-surface-light w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-5">
            <div className="text-center space-y-1.5">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Elige el género de {hud.selfDNA.name}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Conservarás exactamente el mismo gato único que te tocó — mismo pelaje, manchas, ojos y tono de voz. Esta elección es permanente.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2">
              {[
                hud.selfDNA.colors.primary,
                hud.selfDNA.colors.secondary,
                hud.selfDNA.colors.marking,
                hud.selfDNA.colors.eyes,
              ].map((col, idx) => (
                <div
                  key={idx}
                  className="w-8 h-8 rounded-full border border-slate-300/80 shadow-xs"
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.selectGender('female')}
                className="group rounded-2xl border border-slate-200 bg-white/85 hover:bg-rose-50 hover:border-rose-300 p-4 text-left transition-colors cursor-pointer space-y-1.5"
              >
                <span className="font-display text-base font-semibold text-slate-900 block">
                  Hembra
                </span>
                <span className="text-[11px] text-slate-600 leading-snug block">
                  Silueta grácil actual y maullido un poco más agudo.
                </span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.selectGender('male')}
                className="group rounded-2xl border border-slate-200 bg-white/85 hover:bg-amber-50 hover:border-amber-300 p-4 text-left transition-colors cursor-pointer space-y-1.5"
              >
                <span className="font-display text-base font-semibold text-slate-900 block">
                  Macho
                </span>
                <span className="text-[11px] text-slate-600 leading-snug block">
                  Un poco más grande, porte robusto y maullido más grave.
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
