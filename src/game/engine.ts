import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RaceAudio } from './audio';
import {
  buildCircuitEnvironment,
  buildCircuitScene,
  createDriverExitRig,
  createF1CarMesh,
  createPitCrew,
  createPitTagSprite,
  createPodiumStage,
  createWeatherParticles,
  type CircuitBuild,
  type CircuitEnvBuild,
  type DriverExitRig,
  type F1CarRig,
  type PitCrewRig,
  type PodiumDriverEntry,
  type PodiumStageRig,
  type WeatherParticlesRig,
} from './models';
import { createContactShadowTexture } from './textures';
import {
  ACCESSORY_CATALOG,
  calculateRacePayout,
  CAR_CATALOG,
  clampLaps,
  DEFAULT_CUSTOM_WAYPOINTS,
  DEFAULT_EQUIPPED_ACCESSORIES,
  DEFAULT_LAPS,
  DEFAULT_TEAM_CONFIG,
  DIFFICULTY_CONFIGS,
  ENGINE_CATALOG,
  formatMoney,
  getAccessoryById,
  getCarById,
  getCombinedCarStats,
  getEngineById,
  getMaxLapsForDifficulty,
  getPitBayLocalZ,
  getPrincipalById,
  getTyreById,
  MAD_MAX_UNLOCK_COST,
  MAX_PLAYING_UNLOCK_COST,
  MIN_CUSTOM_WAYPOINTS,
  PIT_CREW_FEE_PER_STOP,
  PIT_LANE_SPEED_LIMIT,
  PIT_TRIGGER_RADIUS,
  PLAYER_CONFIG,
  PLAYER_PIT_BAY_INDEX,
  QUALIFYING_DURATION_MS,
  RIVAL_CONFIGS,
  ROAD_HALF_WIDTH,
  STARTING_CASH,
  TEAM_PRINCIPAL_CATALOG,
  TRACK_WAYPOINTS,
  TYRE_CATALOG,
  WEATHER_CONFIGS,
  type AccessorySlot,
  type CameraMode,
  type Difficulty,
  type GamePhase,
  type HudSnapshot,
  type PodiumExitStage,
  type PodiumSequence,
  type QualifyingEntry,
  type RacePayoutBreakdown,
  type RaceResultEntry,
  type TeamConfig,
  type TrackMeta,
  type TrackMode,
  type TrackWaypoint,
  type TyreId,
  type WeatherId,
} from './types';

const BEST_LAP_STORAGE_KEY = 'apex_gp_3d_best_lap_ms';
const TEAM_STORAGE_KEY = 'apex_gp_3d_team_v1';
const SETTINGS_STORAGE_KEY = 'apex_gp_3d_settings_v1';
const CUSTOM_TRACK_STORAGE_KEY = 'apex_gp_3d_custom_track_v1';
const ECONOMY_STORAGE_KEY = 'apex_gp_3d_economy_v1';

// Pre-allocated math helpers (zero per-frame GC allocations)
const _camDesired = new THREE.Vector3();
const _lookDesired = new THREE.Vector3();
const _currentLook = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();

interface RivalRuntime {
  id: string;
  name: string;
  color: string;
  x: number;
  z: number;
  angle: number;
  speed: number;
  baseSpeed: number;
  t: number; // spline progress 0..1
  laneOffset: number;
  lap: number;
  sectorPassed: boolean;
  finished: boolean;
  finishOrder: number;
  pitLaps: number[];
  pittedLaps: number[];
  inPit: boolean;
  pitStage: 'none' | 'entry' | 'service' | 'exit';
  pitLocalZ: number;
  pitTimer: number;
  qualiLapMs: number; // projected fallback before a flying lap completes
  qualiBestMs: number | null; // actual live completed lap time
  qualiLapStartMs: number;
  qualiPaceMult: number;
  bayIndex: number; // 0..9 (player is bay 10 at the end of pit lane)
  pitCrew: PitCrewRig;
  pitTag: { sprite: THREE.Sprite; dispose: () => void };
  rig: F1CarRig;
}

function scheduleRivalPitLaps(totalLaps: number, rivalIdx: number): number[] {
  if (totalLaps <= 1) return [];
  if (totalLaps === 2) return rivalIdx % 2 === 0 ? [2] : [];
  if (totalLaps === 3) return rivalIdx % 2 === 0 ? [2] : [3];
  if (totalLaps === 4) return rivalIdx % 2 === 0 ? [2] : [3];
  if (totalLaps === 5) return rivalIdx % 3 === 0 ? [2, 4] : rivalIdx % 3 === 1 ? [3] : [2, 5];
  if (totalLaps === 6) return rivalIdx % 2 === 0 ? [2, 5] : [3, 5];
  if (totalLaps === 7) return rivalIdx % 3 === 0 ? [2, 5] : rivalIdx % 3 === 1 ? [3, 6] : [3, 5];
  const base = rivalIdx % 3 === 0 ? [3, 6] : rivalIdx % 3 === 1 ? [4, 7] : [3, 7];
  if (totalLaps >= 10 && rivalIdx % 2 === 0) return [...base, 9];
  return base;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function wrapAngle(a: number): number {
  let out = (a + Math.PI) % (2 * Math.PI);
  if (out < 0) out += 2 * Math.PI;
  return out - Math.PI;
}

export class F1GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onWebGLUnavailable: () => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private circuitEnv: CircuitEnvBuild;
  private circuit: CircuitBuild;
  private weatherParticles: WeatherParticlesRig;
  private podiumStage: PodiumStageRig | null = null;
  private driverExitRig: DriverExitRig | null = null;
  private podiumActive = false;
  private podiumSequence: PodiumSequence = 'none';
  private podiumExitTimer = 0;
  private podiumExitStage: PodiumExitStage = 'climbing';
  private podiumPendingTopThree: RaceResultEntry[] = [];
  private maxAniso: number;
  private shadowTex: THREE.Texture;
  private playerRig: F1CarRig;
  private pitCrew: PitCrewRig;
  private rivals: RivalRuntime[] = [];
  private audio = new RaceAudio();

  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private lastHudEmit = 0;
  private contextLost = false;

  // Input state
  private keys = new Set<string>();
  private touchControls = { throttle: false, brake: false, left: false, right: false, handbrake: false };

  // Simulation state
  private phase: GamePhase = 'ready';
  private cameraMode: CameraMode = 'chase';
  private px = 0;
  private pz = 0;
  private pAngle = 0;
  private pSpeed = 0;
  private steerVisual = 0;
  private pSplineT = 0;
  private pLastSplineT = 0;
  private tyreWear = 100;
  private drsAvailable = false;
  private drsActive = false;
  private handbrakeActive = false;
  private drsFlapAngle = 0;
  private inPit = false;
  private inPitLane = false;
  private pitTimer = 0;
  private pitExitCooldown = 0;
  private pitHint = false;
  private lap = 1;
  private totalLaps = DEFAULT_LAPS;
  private difficulty: Difficulty = 'pro';
  private weather: WeatherId = 'pleasant';
  private trackMode: TrackMode = 'normal';
  private customWaypoints: TrackWaypoint[] = DEFAULT_CUSTOM_WAYPOINTS.map((p) => ({ ...p }));
  private team: TeamConfig = { ...DEFAULT_TEAM_CONFIG };
  private cash = STARTING_CASH;
  private ownedCarIds: string[] = [CAR_CATALOG[0].id];
  private ownedEngineIds: string[] = [ENGINE_CATALOG[0].id];
  private equippedCarId = CAR_CATALOG[0].id;
  private equippedEngineId = ENGINE_CATALOG[0].id;
  private ownedTyreIds: TyreId[] = ['soft'];
  private activeTyreId: TyreId = 'soft';
  private ownedAccessoryIds: string[] = ['aero-1', 'brakes-1', 'ers-1', 'crash-2'];
  private equippedAccessoryIds: Record<AccessorySlot, string> = { ...DEFAULT_EQUIPPED_ACCESSORIES };
  private ownedPrincipalIds: string[] = [];
  private equippedPrincipalId: string | null = null;
  private maxPlayingUnlocked = false;
  private madMaxUnlocked = false;
  private racePaused = false;
  private pausedAtMs = 0;
  private radioSpeaking = false;
  private qualifyingTimeLeftMs = QUALIFYING_DURATION_MS;
  private qualifyingElapsedMs = 0;
  private qualifyingBestMs: number | null = null;
  private qualifyingTargetMs = 0;
  private qualifyingResults: QualifyingEntry[] = [];
  private startingGridOrder: string[] = [];
  private pitStopMenuOpen = false;
  private rivalPitRadioCooldown = 0;
  private rivalCrashCount = 0;
  private crashPenaltyTimer = 0;
  private lastPayout: RacePayoutBreakdown | null = null;
  private playerPitStops = 0;
  private pitFeeStops = 0;
  private pitFeePending = false;
  private pitFeeTimer = 0;
  private pitFeeAmount = 0;
  private pitFeePaid = false;
  private idleTimer = 0;
  private idleAnchorX = 0;
  private idleAnchorZ = 0;
  private retirePromptOpen = false;
  private retirePausedAtMs = 0;
  private pitCrewActive = false;
  private sectorPassed = false;
  private warnedTyres = false;
  private offTrack = false;
  private lastOnTrackX = 0;
  private lastOnTrackZ = 0;
  private lastOnTrackAngle = 0;
  private lastOnTrackT = 0;
  private offTrackRecoverCooldown = 0;
  private crashRadioCooldown = 0;
  private lightTimer = 0;
  private lightsLit = 0;
  private radioMsg = 'Configure your race or press Start Race.';
  private radioAccent: HudSnapshot['radioAccent'] = 'gold';
  private lapStartMs = 0;
  private totalRaceMs = 0;
  private bestLapMs: number | null = null;
  private playerFinished = false;
  private nextFinishOrder = 1;
  private playerFinishOrder = 99;
  private showcaseTime = 0;
  private prevPhaseBeforeGarage: GamePhase = 'ready';

  // Precomputed spline lookup for fast nearest-point & progress queries
  private splinePts: { x: number; z: number; t: number }[] = [];

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onWebGLUnavailable: () => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onWebGLUnavailable = onWebGLUnavailable;

    try {
      const saved = window.localStorage.getItem(BEST_LAP_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed > 0) this.bestLapMs = parsed;
      }
      const savedTeam = window.localStorage.getItem(TEAM_STORAGE_KEY);
      if (savedTeam) {
        const parsed = JSON.parse(savedTeam) as Partial<TeamConfig>;
        if (typeof parsed.name === 'string' && parsed.name.trim()) {
          this.team = {
            name: parsed.name.slice(0, 24),
            number: typeof parsed.number === 'string' && parsed.number.trim() ? parsed.number.slice(0, 2) : '16',
            primaryColor: typeof parsed.primaryColor === 'string' ? parsed.primaryColor : DEFAULT_TEAM_CONFIG.primaryColor,
            accentColor: typeof parsed.accentColor === 'string' ? parsed.accentColor : DEFAULT_TEAM_CONFIG.accentColor,
          };
        }
      }
      const savedSettings = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings) as {
          difficulty?: Difficulty;
          weather?: WeatherId;
          totalLaps?: number;
          trackMode?: TrackMode;
        };
        if (
          parsed.difficulty === 'rookie' ||
          parsed.difficulty === 'pro' ||
          parsed.difficulty === 'legend' ||
          parsed.difficulty === 'max_playing' ||
          parsed.difficulty === 'mad_max'
        ) {
          this.difficulty = parsed.difficulty;
        }
        if (parsed.weather && parsed.weather in WEATHER_CONFIGS) {
          this.weather = parsed.weather;
        }
        if (typeof parsed.totalLaps === 'number' && Number.isFinite(parsed.totalLaps)) {
          this.totalLaps = clampLaps(parsed.totalLaps, getMaxLapsForDifficulty(this.difficulty));
        }
        if (parsed.trackMode === 'normal' || parsed.trackMode === 'custom') {
          this.trackMode = parsed.trackMode;
        }
      }
      const savedTrack = window.localStorage.getItem(CUSTOM_TRACK_STORAGE_KEY);
      if (savedTrack) {
        const parsed = JSON.parse(savedTrack) as TrackWaypoint[];
        if (
          Array.isArray(parsed) &&
          parsed.length >= MIN_CUSTOM_WAYPOINTS &&
          parsed.every((p) => typeof p?.x === 'number' && typeof p?.z === 'number' && Number.isFinite(p.x) && Number.isFinite(p.z))
        ) {
          this.customWaypoints = parsed;
        }
      }
      const savedEcon = window.localStorage.getItem(ECONOMY_STORAGE_KEY);
      if (savedEcon) {
        const parsed = JSON.parse(savedEcon) as {
          cash?: number;
          ownedCarIds?: string[];
          ownedEngineIds?: string[];
          equippedCarId?: string;
          equippedEngineId?: string;
          ownedTyreIds?: TyreId[];
          activeTyreId?: TyreId;
          ownedAccessoryIds?: string[];
          equippedAccessoryIds?: Partial<Record<AccessorySlot, string>>;
          ownedPrincipalIds?: string[];
          equippedPrincipalId?: string | null;
          maxPlayingUnlocked?: boolean;
          madMaxUnlocked?: boolean;
        };
        if (typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) && parsed.cash >= 0) {
          this.cash = Math.round(parsed.cash);
        }
        if (Array.isArray(parsed.ownedCarIds) && parsed.ownedCarIds.length > 0) {
          const valid = parsed.ownedCarIds.filter((id) => CAR_CATALOG.some((c) => c.id === id));
          if (valid.length > 0) {
            this.ownedCarIds = Array.from(new Set([CAR_CATALOG[0].id, ...valid]));
          }
        }
        if (Array.isArray(parsed.ownedEngineIds) && parsed.ownedEngineIds.length > 0) {
          const valid = parsed.ownedEngineIds.filter((id) => ENGINE_CATALOG.some((e) => e.id === id));
          if (valid.length > 0) {
            this.ownedEngineIds = Array.from(new Set([ENGINE_CATALOG[0].id, ...valid]));
          }
        }
        if (typeof parsed.equippedCarId === 'string' && this.ownedCarIds.includes(parsed.equippedCarId)) {
          this.equippedCarId = parsed.equippedCarId;
        }
        if (typeof parsed.equippedEngineId === 'string' && this.ownedEngineIds.includes(parsed.equippedEngineId)) {
          this.equippedEngineId = parsed.equippedEngineId;
        }
        if (Array.isArray(parsed.ownedTyreIds) && parsed.ownedTyreIds.length > 0) {
          const validTyres = parsed.ownedTyreIds.filter((id) =>
            TYRE_CATALOG.some((t) => t.id === id)
          );
          if (validTyres.length > 0) {
            this.ownedTyreIds = Array.from(new Set<TyreId>(['soft', ...validTyres]));
          }
        }
        if (parsed.activeTyreId && this.ownedTyreIds.includes(parsed.activeTyreId)) {
          this.activeTyreId = parsed.activeTyreId;
        }
        if (Array.isArray(parsed.ownedAccessoryIds) && parsed.ownedAccessoryIds.length > 0) {
          const validAcc = parsed.ownedAccessoryIds.filter((id) =>
            ACCESSORY_CATALOG.some((a) => a.id === id)
          );
          if (validAcc.length > 0) {
            this.ownedAccessoryIds = Array.from(
              new Set(['aero-1', 'brakes-1', 'ers-1', 'crash-2', ...validAcc])
            );
          }
        }
        if (parsed.equippedAccessoryIds) {
          (['aero', 'brakes', 'ers', 'crash'] as AccessorySlot[]).forEach((slot) => {
            const candidate = parsed.equippedAccessoryIds?.[slot];
            if (candidate && this.ownedAccessoryIds.includes(candidate)) {
              const spec = getAccessoryById(candidate);
              if (spec && spec.slot === slot) {
                this.equippedAccessoryIds[slot] = candidate;
              }
            }
          });
        }
        if (Array.isArray(parsed.ownedPrincipalIds)) {
          this.ownedPrincipalIds = Array.from(
            new Set(
              parsed.ownedPrincipalIds.filter((id) =>
                TEAM_PRINCIPAL_CATALOG.some((p) => p.id === id)
              )
            )
          );
        }
        if (
          typeof parsed.equippedPrincipalId === 'string' &&
          this.ownedPrincipalIds.includes(parsed.equippedPrincipalId)
        ) {
          this.equippedPrincipalId = parsed.equippedPrincipalId;
        }
        if (parsed.maxPlayingUnlocked === true) {
          this.maxPlayingUnlocked = true;
        }
        if (parsed.madMaxUnlocked === true) {
          this.madMaxUnlocked = true;
        }
      }
      if (this.difficulty === 'mad_max' && !this.madMaxUnlocked) {
        this.difficulty = this.maxPlayingUnlocked ? 'max_playing' : 'pro';
      } else if (this.difficulty === 'max_playing' && !this.maxPlayingUnlocked) {
        this.difficulty = 'pro';
      }
      this.totalLaps = clampLaps(this.totalLaps, getMaxLapsForDifficulty(this.difficulty));
    } catch {
      // Ignore storage access errors
    }

    this.isSoftwareGl = detectSoftwareGl();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.onWebGLUnavailable();
      throw new Error('WebGL unavailable');
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    // Scene & fog matching horizon (tuned for extended GP circuit)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9ec5e6');
    this.scene.fog = new THREE.FogExp2('#b9d6ee', 0.00145);

    // Studio RoomEnvironment for realistic metallic & clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 1650);

    // Warm/cool 3-point outdoor lighting rig (driven dynamically by weather)
    this.hemiLight = new THREE.HemisphereLight('#bfe0ff', '#315938', 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff2d9', 2.2);
    this.keyLight.position.set(85, 130, 50);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.camera.near = 20;
      this.keyLight.shadow.camera.far = 320;
      const d = 80;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.025;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight('#b0d4ff', 0.65);
    this.rimLight.position.set(-90, 45, -120);
    this.scene.add(this.rimLight);

    // Build permanent environment + weather particles + initial track & pit crew
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.circuitEnv = buildCircuitEnvironment(this.scene, this.maxAniso, this.weather);
    this.weatherParticles = createWeatherParticles(this.scene);

    const activeWaypoints = this.trackMode === 'custom' ? this.customWaypoints : TRACK_WAYPOINTS;
    this.circuit = buildCircuitScene(
      this.scene,
      this.maxAniso,
      activeWaypoints,
      this.trackMode === 'custom',
      this.team,
      this.weather
    );
    this.applyWeatherEnvironment();
    this.refreshSplineLookup();

    // Build Player & Rival composite 3D F1 cars + animated Pit Crew
    this.shadowTex = createContactShadowTexture();
    this.playerRig = createF1CarMesh(this.team.primaryColor, this.team.accentColor, this.shadowTex);
    this.scene.add(this.playerRig.root);

    this.pitCrew = createPitCrew(this.team.primaryColor, this.team.accentColor);
    this.pitCrew.root.position.set(this.circuit.meta.pitBoxX, 0, this.circuit.meta.pitBoxZ);
    this.pitCrew.root.rotation.y = this.circuit.meta.pitBoxAngle;
    this.scene.add(this.pitCrew.root);

    this.rivals = RIVAL_CONFIGS.map((cfg, idx) => {
      const rig = createF1CarMesh(cfg.color, cfg.accent, this.shadowTex);
      this.scene.add(rig.root);
      const bayIndex = idx;
      const bay = this.circuit.meta.pitBays[bayIndex] ?? {
        x: this.circuit.meta.pitBoxX,
        z: this.circuit.meta.pitBoxZ,
        angle: this.circuit.meta.pitBoxAngle,
      };
      const pitCrew = createPitCrew(cfg.color, cfg.accent);
      pitCrew.root.position.set(bay.x, 0, bay.z);
      pitCrew.root.rotation.y = bay.angle;
      this.scene.add(pitCrew.root);
      const pitTag = createPitTagSprite(`#${cfg.number}`, cfg.color);
      rig.root.add(pitTag.sprite);
      return {
        id: cfg.id,
        name: cfg.name,
        color: cfg.color,
        x: cfg.x,
        z: cfg.z,
        angle: 0,
        speed: 0,
        baseSpeed: cfg.speed,
        t: 0.992 - idx * 0.009,
        laneOffset: idx % 2 === 0 ? -4.8 : 4.8,
        lap: 1,
        sectorPassed: false,
        finished: false,
        finishOrder: 99,
        pitLaps: [],
        pittedLaps: [],
        inPit: false,
        pitStage: 'none',
        pitLocalZ: 0,
        pitTimer: 0,
        qualiLapMs: 0,
        qualiBestMs: null,
        qualiLapStartMs: 0,
        qualiPaceMult: 0.94 + Math.random() * 0.1,
        bayIndex,
        pitCrew,
        pitTag,
        rig,
      };
    });

    this.resetPositions();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud(true);

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return;
    }

    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    this.keys.add(k);

    if (this.retirePromptOpen) {
      return;
    }

    if ((k === 'p' || k === 'escape') && !e.repeat) {
      if (this.phase === 'racing' || this.phase === 'qualifying' || this.phase === 'lights') {
        this.togglePause();
        return;
      }
    }
    if (this.racePaused) {
      return;
    }

    if (k === 'e' && !e.repeat) {
      this.toggleDrs();
    } else if (k === 'c' && !e.repeat) {
      this.toggleCamera();
    } else if (k === 'r' && !e.repeat && this.phase !== 'ready' && this.phase !== 'garage') {
      this.startRace();
    } else if ((k === 'enter' || k === ' ') && this.phase === 'ready') {
      this.startRace();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  public setTouchControl(control: keyof typeof this.touchControls, pressed: boolean): void {
    this.audio.unlock();
    this.touchControls[control] = pressed;
  }

  private getStats() {
    return getCombinedCarStats(
      this.equippedCarId,
      this.equippedEngineId,
      this.activeTyreId,
      this.equippedAccessoryIds,
      this.equippedPrincipalId
    );
  }

  public startRace(): void {
    this.startQualifying();
  }

  public startQualifying(): void {
    this.audio.unlock();
    this.resetPositions();
    this.lastPayout = null;
    this.pitStopMenuOpen = false;
    this.retirePromptOpen = false;
    this.racePaused = false;
    this.pausedAtMs = 0;
    this.idleTimer = 0;
    this.idleAnchorX = this.px;
    this.idleAnchorZ = this.pz;
    this.qualifyingTimeLeftMs = QUALIFYING_DURATION_MS;
    this.qualifyingElapsedMs = 0;
    this.qualifyingBestMs = null;
    this.qualifyingResults = [];
    this.startingGridOrder = [];
    this.rivalCrashCount = 0;
    this.crashPenaltyTimer = 0;

    const curveLen = Math.max(120, this.circuit.curve.getLength());
    const diffCfg = DIFFICULTY_CONFIGS[this.difficulty];
    let fastest = Infinity;
    this.rivals.forEach((r, idx) => {
      r.qualiPaceMult = 0.92 + Math.random() * 0.12;
      const effectiveSpeed = Math.max(24, r.baseSpeed * diffCfg.aiSpeedMultiplier * 0.9 * r.qualiPaceMult);
      r.qualiLapMs = Math.round((curveLen / effectiveSpeed) * 1000);
      r.qualiBestMs = null;
      r.qualiLapStartMs = 0;
      r.pitLaps = [];
      r.pittedLaps = [];
      r.inPit = false;
      r.pitStage = 'none';
      r.pitTimer = 0;
      r.pitTag.sprite.visible = false;
      r.sectorPassed = false;
      // Spread rivals cleanly on track so everyone runs live qualifying laps
      const spreadT = (0.04 + idx * 0.085) % 1;
      const pt = this.circuit.curve.getPointAt(spreadT);
      const tangent = this.circuit.curve.getTangentAt(spreadT).normalize();
      const nx = -tangent.z;
      const nz = tangent.x;
      r.laneOffset = idx % 2 === 0 ? -4.2 : 4.2;
      r.x = pt.x + nx * r.laneOffset;
      r.z = pt.z + nz * r.laneOffset;
      r.angle = Math.atan2(tangent.x, tangent.z);
      r.speed = r.baseSpeed * diffCfg.aiSpeedMultiplier * 0.65;
      r.t = spreadT;
      r.rig.root.visible = true;
      r.rig.root.position.set(r.x, 0, r.z);
      r.rig.root.rotation.y = r.angle;
      if (r.qualiLapMs < fastest) fastest = r.qualiLapMs;
    });
    this.qualifyingTargetMs = Number.isFinite(fastest) ? fastest : 22000;

    this.phase = 'qualifying';
    this.lapStartMs = performance.now();
    this.triggerRadio(
      'Qualifying live! Rivals are on track — 1:00 for fastest lap!',
      'cyan',
      true
    );
    this.emitHud(true);
  }

  private getQualifyingStandings(includeFallback: boolean): QualifyingEntry[] {
    const entries: {
      id: string;
      name: string;
      color: string;
      isPlayer: boolean;
      lapTimeMs: number | null;
    }[] = [
      {
        id: 'player',
        name: `${this.team.name.trim() || 'Your Team'} #${this.team.number}`,
        color: this.team.primaryColor,
        isPlayer: true,
        lapTimeMs: this.qualifyingBestMs,
      },
      ...this.rivals.map((r) => ({
        id: r.id,
        name: r.name,
        color: r.color,
        isPlayer: false,
        lapTimeMs: r.qualiBestMs ?? (includeFallback ? r.qualiLapMs : null),
      })),
    ];

    entries.sort((a, b) => {
      if (a.lapTimeMs === null && b.lapTimeMs === null) return 0;
      if (a.lapTimeMs === null) return 1;
      if (b.lapTimeMs === null) return -1;
      return a.lapTimeMs - b.lapTimeMs;
    });

    return entries.map((e, idx) => ({ ...e, position: idx + 1 }));
  }

  public finishQualifying(): void {
    if (this.phase !== 'qualifying') return;
    this.pSpeed = 0;
    this.drsActive = false;
    this.handbrakeActive = false;

    this.qualifyingResults = this.getQualifyingStandings(true);
    this.startingGridOrder = this.qualifyingResults.map((e) => e.id);
    this.rivals.forEach((r) => {
      r.rig.root.visible = true;
    });

    const playerEntry = this.qualifyingResults.find((e) => e.isPlayer);
    const gridPos = playerEntry ? playerEntry.position : this.rivals.length + 1;
    this.phase = 'quali_results';
    this.triggerRadio(
      gridPos === 1
        ? 'POLE POSITION! You start P1!'
        : `Qualifying complete! Starting P${gridPos} on the grid.`,
      gridPos === 1 ? 'green' : 'gold',
      true
    );
    this.emitHud(true);
  }

  public launchRaceFromGrid(): void {
    this.audio.unlock();
    this.resetPositions();
    this.lastPayout = null;
    this.pitStopMenuOpen = false;

    const order =
      this.startingGridOrder.length === this.rivals.length + 1
        ? this.startingGridOrder
        : ['player', ...this.rivals.map((r) => r.id)];

    const curveLen = Math.max(120, this.circuit.curve.getLength());
    const slotSpacing = 8.2;

    order.forEach((id, slotIdx) => {
      const slotDist = slotIdx * slotSpacing;
      const safeT = (1 - Math.min(0.32, slotDist / curveLen)) % 1;
      const pt = this.circuit.curve.getPointAt(safeT);
      const tangent = this.circuit.curve.getTangentAt(safeT).normalize();
      const nx = -tangent.z;
      const nz = tangent.x;
      const laneOffset = slotIdx === 0 ? 0 : slotIdx % 2 === 1 ? -4.2 : 4.2;
      const wx = pt.x + nx * laneOffset;
      const wz = pt.z + nz * laneOffset;
      const angle = Math.atan2(tangent.x, tangent.z);

      if (id === 'player') {
        this.px = wx;
        this.pz = wz;
        this.pAngle = angle;
        this.pSplineT = safeT;
        this.pLastSplineT = safeT;
        this.lastOnTrackX = wx;
        this.lastOnTrackZ = wz;
        this.lastOnTrackAngle = angle;
        this.lastOnTrackT = safeT;
        this.playerRig.root.position.set(this.px, 0, this.pz);
        this.playerRig.root.rotation.y = this.pAngle;
      } else {
        const r = this.rivals.find((rv) => rv.id === id);
        if (r) {
          const rIdx = this.rivals.indexOf(r);
          r.x = wx;
          r.z = wz;
          r.angle = angle;
          r.speed = 0;
          r.t = safeT;
          r.laneOffset = laneOffset === 0 ? -4.2 : laneOffset;
          r.lap = 1;
          r.sectorPassed = false;
          r.finished = false;
          r.finishOrder = 99;
          r.pitLaps = scheduleRivalPitLaps(this.totalLaps, rIdx);
          r.pittedLaps = [];
          r.inPit = false;
          r.pitStage = 'none';
          r.pitTimer = 0;
          r.pitTag.sprite.visible = false;
          r.rig.root.visible = true;
          r.rig.root.position.set(r.x, 0, r.z);
          r.rig.root.rotation.y = r.angle;
        }
      }
    });

    const pGrid = order.indexOf('player') + 1;
    this.phase = 'lights';
    this.lightTimer = 0;
    this.lightsLit = 0;
    this.triggerRadio(
      `Starting P${pGrid} · Wait for the 5 red lights... (${DIFFICULTY_CONFIGS[this.difficulty].label} · ${this.totalLaps}L)`,
      'red',
      true,
      true
    );
    this.emitHud(true);
  }

  public confirmPitStopTyre(tyreId: TyreId): void {
    this.audio.unlock();
    if (!this.ownedTyreIds.includes(tyreId)) return;
    const tyre = getTyreById(tyreId);
    this.activeTyreId = tyreId;
    this.persistEconomy();

    const diffCfg = DIFFICULTY_CONFIGS[this.difficulty];
    const stats = this.getStats();
    this.pitStopMenuOpen = false;
    this.inPit = true;
    this.playerPitStops += 1;
    this.pitTimer = diffCfg.pitDuration * stats.pitDurationMult;
    this.phase = 'racing';
    this.triggerRadio(`Box, box! Fitting ${tyre.shortLabel} tyres... (Stop #${this.playerPitStops})`, 'gold', true);
    this.audio.playPitGun();
    this.emitHud(true);
  }

  public confirmRetire(retire: boolean): void {
    this.audio.unlock();
    if (!this.retirePromptOpen) return;
    this.retirePromptOpen = false;
    this.keys.clear();

    if (retire) {
      // Do not take or give any money; restart the game cleanly to the Ready screen
      this.pitFeePending = false;
      this.pitFeeStops = 0;
      this.pitFeeAmount = 0;
      this.pitFeePaid = false;
      this.pitFeeTimer = 0;
      this.lastPayout = null;
      this.pitStopMenuOpen = false;
      this.resetPositions();
      this.phase = 'ready';
      this.triggerRadio('Retired from the race. No money taken or given — game restarted.', 'gold', false);
      this.emitHud(true);
      return;
    }

    // Continue the game and reset the 40s inactivity timer so it asks again if user stays stationary
    if (this.retirePausedAtMs > 0) {
      this.lapStartMs += performance.now() - this.retirePausedAtMs;
      this.retirePausedAtMs = 0;
    }
    this.idleTimer = 0;
    this.idleAnchorX = this.px;
    this.idleAnchorZ = this.pz;
    this.triggerRadio('Continuing race — move your car!', 'cyan', true);
    this.emitHud(true);
  }

  public togglePause(): void {
    this.audio.unlock();
    if (
      this.retirePromptOpen ||
      (this.phase !== 'racing' && this.phase !== 'qualifying' && this.phase !== 'lights')
    ) {
      return;
    }

    if (!this.racePaused) {
      this.racePaused = true;
      this.pausedAtMs = performance.now();
      this.keys.clear();
      this.touchControls = { throttle: false, brake: false, left: false, right: false, handbrake: false };
      this.handbrakeActive = false;
      this.triggerRadio('Race paused. Click Resume to continue.', 'gold', false, false);
    } else {
      this.racePaused = false;
      if (this.pausedAtMs > 0) {
        const pausedDuration = performance.now() - this.pausedAtMs;
        this.lapStartMs += pausedDuration;
        this.pausedAtMs = 0;
      }
      this.idleTimer = 0;
      this.idleAnchorX = this.px;
      this.idleAnchorZ = this.pz;
      this.triggerRadio('Race resumed — go, go, go!', 'green', true, false);
    }
    this.emitHud(true);
  }

  public openGarage(): void {
    if (this.phase === 'garage') return;
    this.prevPhaseBeforeGarage =
      this.phase === 'finished' || this.phase === 'pitstop' ? 'ready' : this.phase;
    this.pitStopMenuOpen = false;
    this.phase = 'garage';
    // Move car cleanly into the pit box in front of the team fascia banner
    this.pSpeed = 0;
    this.drsActive = false;
    this.playerRig.root.position.set(this.circuit.meta.pitBoxX, 0, this.circuit.meta.pitBoxZ);
    this.playerRig.root.rotation.y = this.circuit.meta.pitBoxAngle;
    this.radioMsg = `Garage: customizing ${this.team.name} #${this.team.number}`;
    this.radioAccent = 'cyan';
    this.emitHud(true);
  }

  public closeGarage(): void {
    if (this.phase !== 'garage') return;
    if (this.prevPhaseBeforeGarage === 'racing' || this.prevPhaseBeforeGarage === 'qualifying') {
      // Restore active on-track position
      this.playerRig.root.position.set(this.px, 0, this.pz);
      this.playerRig.root.rotation.y = this.pAngle;
      this.phase = this.prevPhaseBeforeGarage;
    } else if (this.prevPhaseBeforeGarage === 'quali_results') {
      this.phase = 'quali_results';
    } else {
      this.resetPositions();
      this.phase = 'ready';
      this.radioMsg = 'Ready on the grid. Press Start Race.';
      this.radioAccent = 'gold';
    }
    this.emitHud(true);
  }

  public setTeamConfig(next: TeamConfig): void {
    const cleanNum = next.number.replace(/[^0-9]/g, '').slice(0, 2) || '1';
    this.team = {
      name: next.name.slice(0, 24),
      number: cleanNum,
      primaryColor: next.primaryColor,
      accentColor: next.accentColor,
    };
    this.playerRig.updateLivery(this.team.primaryColor, this.team.accentColor);
    this.pitCrew.setTeamColors(this.team.primaryColor, this.team.accentColor);
    this.circuit.updateGarageSign(
      this.team.name,
      this.team.number,
      this.team.primaryColor,
      this.team.accentColor
    );
    try {
      window.localStorage.setItem(TEAM_STORAGE_KEY, JSON.stringify(this.team));
    } catch {
      // Ignore storage access errors
    }
    if (this.phase === 'garage') {
      this.radioMsg = `Garage: customizing ${this.team.name.trim() || 'Your Team'} #${this.team.number}`;
    }
    this.emitHud(true);
  }

  public setDifficulty(next: Difficulty): void {
    this.audio.unlock();
    if (next === 'mad_max' && !this.madMaxUnlocked) {
      if (this.cash < MAD_MAX_UNLOCK_COST) {
        this.triggerRadio(
          `Need ${formatMoney(MAD_MAX_UNLOCK_COST - this.cash)} more to unlock Mad Max (${formatMoney(MAD_MAX_UNLOCK_COST)}).`,
          'red',
          true
        );
        this.emitHud(true);
        return;
      }
      this.cash -= MAD_MAX_UNLOCK_COST;
      this.madMaxUnlocked = true;
      this.difficulty = 'mad_max';
      this.persistEconomy();
      this.persistSettings();
      this.audio.playPurchase();
      this.triggerRadio(
        'Mad Max unlocked! Rivals are faster and will hunt you down relentlessly.',
        'red',
        true
      );
      this.emitHud(true);
      return;
    }
    if (next === 'max_playing' && !this.maxPlayingUnlocked) {
      if (this.cash < MAX_PLAYING_UNLOCK_COST) {
        this.triggerRadio(
          `Need ${formatMoney(MAX_PLAYING_UNLOCK_COST - this.cash)} more to unlock Max Playing (${formatMoney(MAX_PLAYING_UNLOCK_COST)}).`,
          'red',
          true
        );
        this.emitHud(true);
        return;
      }
      this.cash -= MAX_PLAYING_UNLOCK_COST;
      this.maxPlayingUnlocked = true;
      this.difficulty = 'max_playing';
      this.persistEconomy();
      this.persistSettings();
      this.audio.playPurchase();
      this.triggerRadio(
        'Max Playing unlocked! Good luck — the competition is brutal.',
        'red',
        true
      );
      this.emitHud(true);
      return;
    }
    this.difficulty = next;
    this.totalLaps = clampLaps(this.totalLaps, getMaxLapsForDifficulty(this.difficulty));
    this.persistSettings();
    this.emitHud(true);
  }

  public setWeather(next: WeatherId): void {
    if (this.weather === next) return;
    this.weather = next;
    this.circuitEnv.applyWeather(next);
    this.circuit.applyWeather(next);
    this.applyWeatherEnvironment();
    this.persistSettings();
    const cfg = WEATHER_CONFIGS[next];
    this.radioMsg = `Weather set to ${cfg.label} (${cfg.tempLabel}) — ${cfg.description}.`;
    this.radioAccent = next === 'wet' || next === 'snow' ? 'cyan' : next === 'hot' || next === 'sunset' ? 'gold' : 'green';
    this.emitHud(true);
  }

  private applyWeatherEnvironment(): void {
    const cfg = WEATHER_CONFIGS[this.weather];
    this.scene.background = new THREE.Color(cfg.fogColor);
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
    this.hemiLight.color.set(cfg.hemiSky);
    this.hemiLight.groundColor.set(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.keyLight.color.set(cfg.keyColor);
    this.keyLight.intensity = cfg.keyIntensity;
    this.rimLight.color.set(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;
    this.renderer.toneMappingExposure = cfg.exposure;
    this.weatherParticles.setMode(cfg.particleType);
  }

  private startDriverExitSequence(topThree: RaceResultEntry[]): void {
    this.hidePodium();
    this.podiumPendingTopThree = topThree;
    this.podiumSequence = 'driver_exit';
    this.podiumExitTimer = 0;
    this.podiumExitStage = 'climbing';
    this.driverExitRig = createDriverExitRig(
      this.scene,
      this.team.primaryColor,
      this.team.accentColor
    );
    this.driverExitRig.update(0, this.px, this.pz, this.pAngle);
  }

  public skipToPodium(): void {
    if (this.podiumSequence !== 'driver_exit' || this.podiumPendingTopThree.length === 0) return;
    this.showPodium(this.podiumPendingTopThree);
    this.audio.playChampagnePop();
    this.emitHud(true);
  }

  private showPodium(topThree: RaceResultEntry[]): void {
    if (this.driverExitRig) {
      this.driverExitRig.dispose();
      this.driverExitRig = null;
    }
    if (this.podiumStage) {
      this.podiumStage.dispose();
      this.podiumStage = null;
    }
    const entries: PodiumDriverEntry[] = topThree.slice(0, 3).map((e, i) => ({
      name: e.name,
      color: e.color,
      accent: e.isPlayer ? this.team.accentColor : '#f8fafc',
      position: (i + 1) as 1 | 2 | 3,
      isPlayer: e.isPlayer,
    }));
    this.podiumStage = createPodiumStage(this.scene, this.maxAniso, entries);
    this.podiumActive = true;
    this.podiumSequence = 'podium';
    // Temporarily hide circuit & cars so the chosen weather sky frames the podium stage cleanly
    this.circuit.root.visible = false;
    this.playerRig.root.visible = false;
    this.pitCrew.root.visible = false;
    this.rivals.forEach((r) => {
      r.rig.root.visible = false;
      r.pitCrew.root.visible = false;
    });
    // Position celebratory key lighting directly on the podium stage
    this.keyLight.position.set(16, 26, 22);
    this.keyLight.target.position.set(0, 2.5, 0);
  }

  private hidePodium(): void {
    if (this.driverExitRig) {
      this.driverExitRig.dispose();
      this.driverExitRig = null;
    }
    if (this.podiumStage) {
      this.podiumStage.dispose();
      this.podiumStage = null;
    }
    this.podiumActive = false;
    this.podiumSequence = 'none';
    this.podiumExitTimer = 0;
    this.podiumExitStage = 'climbing';
    this.podiumPendingTopThree = [];
    this.circuit.root.visible = true;
    this.playerRig.root.visible = true;
    this.pitCrew.root.visible = true;
    this.rivals.forEach((r) => {
      r.rig.root.visible = true;
      r.pitCrew.root.visible = true;
    });
  }

  public setTotalLaps(laps: number): void {
    this.totalLaps = clampLaps(laps, getMaxLapsForDifficulty(this.difficulty));
    this.persistSettings();
    this.emitHud(true);
  }

  private persistEconomy(): void {
    try {
      window.localStorage.setItem(
        ECONOMY_STORAGE_KEY,
        JSON.stringify({
          cash: this.cash,
          ownedCarIds: this.ownedCarIds,
          ownedEngineIds: this.ownedEngineIds,
          equippedCarId: this.equippedCarId,
          equippedEngineId: this.equippedEngineId,
          ownedTyreIds: this.ownedTyreIds,
          activeTyreId: this.activeTyreId,
          ownedAccessoryIds: this.ownedAccessoryIds,
          equippedAccessoryIds: this.equippedAccessoryIds,
          ownedPrincipalIds: this.ownedPrincipalIds,
          equippedPrincipalId: this.equippedPrincipalId,
          maxPlayingUnlocked: this.maxPlayingUnlocked,
          madMaxUnlocked: this.madMaxUnlocked,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  public buyOrEquipCar(carId: string): void {
    this.audio.unlock();
    const car = getCarById(carId);
    const owned = this.ownedCarIds.includes(car.id);
    if (!owned) {
      if (this.cash < car.price) {
        this.triggerRadio(`Need ${formatMoney(car.price - this.cash)} more for ${car.name}.`, 'red', false);
        this.emitHud(true);
        return;
      }
      this.cash -= car.price;
      this.ownedCarIds = [...this.ownedCarIds, car.id];
      this.audio.playPurchase();
    }
    this.equippedCarId = car.id;
    // Apply the car's signature livery so each purchased tier stands out in 3D
    this.setTeamConfig({
      ...this.team,
      primaryColor: car.defaultPrimary,
      accentColor: car.defaultAccent,
    });
    this.persistEconomy();
    this.radioMsg = owned
      ? `Equipped ${car.name} (Tier ${car.tier})`
      : `Bought & equipped ${car.name}!`;
    this.radioAccent = 'green';
    this.emitHud(true);
  }

  public buyOrEquipEngine(engineId: string): void {
    this.audio.unlock();
    const engine = getEngineById(engineId);
    const owned = this.ownedEngineIds.includes(engine.id);
    if (!owned) {
      if (this.cash < engine.price) {
        this.triggerRadio(`Need ${formatMoney(engine.price - this.cash)} more for ${engine.name}.`, 'red', false);
        this.emitHud(true);
        return;
      }
      this.cash -= engine.price;
      this.ownedEngineIds = [...this.ownedEngineIds, engine.id];
      this.audio.playPurchase();
    }
    this.equippedEngineId = engine.id;
    this.persistEconomy();
    this.radioMsg = owned
      ? `Installed ${engine.name}`
      : `Bought & installed ${engine.name}!`;
    this.radioAccent = 'green';
    this.emitHud(true);
  }

  public buyOrEquipTyre(tyreId: TyreId): void {
    this.audio.unlock();
    const tyre = getTyreById(tyreId);
    const owned = this.ownedTyreIds.includes(tyre.id);
    if (!owned) {
      if (this.cash < tyre.price) {
        this.triggerRadio(`Need ${formatMoney(tyre.price - this.cash)} more for ${tyre.name}.`, 'red', false);
        this.emitHud(true);
        return;
      }
      this.cash -= tyre.price;
      this.ownedTyreIds = [...this.ownedTyreIds, tyre.id];
      this.audio.playPurchase();
    }
    this.activeTyreId = tyre.id;
    this.persistEconomy();
    this.radioMsg = owned
      ? `Selected ${tyre.name}`
      : `Bought & fitted ${tyre.name}!`;
    this.radioAccent = 'green';
    this.emitHud(true);
  }

  public buyOrEquipAccessory(accessoryId: string): void {
    this.audio.unlock();
    const acc = getAccessoryById(accessoryId);
    if (!acc) return;
    const owned = this.ownedAccessoryIds.includes(acc.id);
    if (!owned) {
      if (this.cash < acc.price) {
        this.triggerRadio(`Need ${formatMoney(acc.price - this.cash)} more for ${acc.name}.`, 'red', false);
        this.emitHud(true);
        return;
      }
      this.cash -= acc.price;
      this.ownedAccessoryIds = [...this.ownedAccessoryIds, acc.id];
      this.audio.playPurchase();
    }
    this.equippedAccessoryIds = {
      ...this.equippedAccessoryIds,
      [acc.slot]: acc.id,
    };
    this.persistEconomy();
    this.radioMsg = owned
      ? `Equipped ${acc.name}`
      : `Bought & fitted ${acc.name}!`;
    this.radioAccent = 'green';
    this.emitHud(true);
  }

  public buyOrEquipPrincipal(principalId: string): void {
    this.audio.unlock();
    const principal = TEAM_PRINCIPAL_CATALOG.find((p) => p.id === principalId);
    if (!principal) return;
    const owned = this.ownedPrincipalIds.includes(principal.id);
    if (!owned) {
      if (this.cash < principal.price) {
        this.triggerRadio(
          `Need ${formatMoney(principal.price - this.cash)} more to hire ${principal.name}.`,
          'red',
          false
        );
        this.emitHud(true);
        return;
      }
      this.cash -= principal.price;
      this.ownedPrincipalIds = [...this.ownedPrincipalIds, principal.id];
      this.audio.playPurchase();
    }
    this.equippedPrincipalId = principal.id;
    this.persistEconomy();
    this.triggerRadio(
      owned
        ? `${principal.name} back on the pit wall — radio check, loud and clear!`
        : `Hired Team Principal ${principal.name}! Radio check, loud and clear!`,
      'green',
      true,
      true
    );
    this.emitHud(true);
  }

  public setTrackMode(mode: TrackMode): void {
    if (this.trackMode === mode) return;
    this.trackMode = mode;
    this.persistSettings();
    this.rebuildCircuit();
    this.emitHud(true);
  }

  public setCustomTrackWaypoints(points: TrackWaypoint[]): void {
    if (points.length < MIN_CUSTOM_WAYPOINTS) return;
    this.customWaypoints = points.map((p) => ({ x: Math.round(p.x), z: Math.round(p.z) }));
    try {
      window.localStorage.setItem(CUSTOM_TRACK_STORAGE_KEY, JSON.stringify(this.customWaypoints));
    } catch {
      // Ignore storage access errors
    }
    this.trackMode = 'custom';
    this.persistSettings();
    this.rebuildCircuit();
    this.emitHud(true);
  }

  public getCustomTrackWaypoints(): TrackWaypoint[] {
    return this.customWaypoints.map((p) => ({ ...p }));
  }

  public getTrackMeta(): TrackMeta {
    return this.circuit.meta;
  }

  private refreshSplineLookup(): void {
    this.splinePts = [];
    for (let i = 0; i < this.circuit.samplePoints.length - 1; i++) {
      const sp = this.circuit.samplePoints[i];
      this.splinePts.push({ x: sp.x, z: sp.z, t: i / (this.circuit.samplePoints.length - 1) });
    }
  }

  private rebuildCircuit(): void {
    this.hidePodium();
    this.circuit.dispose();
    const activeWaypoints = this.trackMode === 'custom' ? this.customWaypoints : TRACK_WAYPOINTS;
    this.circuit = buildCircuitScene(
      this.scene,
      this.maxAniso,
      activeWaypoints,
      this.trackMode === 'custom',
      this.team,
      this.weather
    );
    this.refreshSplineLookup();
    this.pitCrew.root.position.set(this.circuit.meta.pitBoxX, 0, this.circuit.meta.pitBoxZ);
    this.pitCrew.root.rotation.y = this.circuit.meta.pitBoxAngle;
    this.rivals.forEach((r) => {
      const bay = this.circuit.meta.pitBays[r.bayIndex];
      if (bay) {
        r.pitCrew.root.position.set(bay.x, 0, bay.z);
        r.pitCrew.root.rotation.y = bay.angle;
      }
    });
    this.resetPositions();
    if (this.phase === 'garage') {
      this.playerRig.root.position.set(this.circuit.meta.pitBoxX, 0, this.circuit.meta.pitBoxZ);
      this.playerRig.root.rotation.y = this.circuit.meta.pitBoxAngle;
    } else {
      this.phase = 'ready';
      this.radioMsg =
        this.trackMode === 'custom'
          ? `Own track loaded (${this.circuit.meta.lengthMeters}m). Press Start Race.`
          : 'Normal track loaded. Press Start Race.';
      this.radioAccent = 'cyan';
    }
  }

  private startLocalToWorld(lx: number, lz: number): { x: number; z: number } {
    const m = this.circuit.meta;
    return {
      x: m.startX + lx * Math.cos(m.startAngle) + lz * Math.sin(m.startAngle),
      z: m.startZ - lx * Math.sin(m.startAngle) + lz * Math.cos(m.startAngle),
    };
  }

  private worldToStartLocal(wx: number, wz: number): { x: number; z: number } {
    const m = this.circuit.meta;
    const dx = wx - m.startX;
    const dz = wz - m.startZ;
    return {
      x: dx * Math.cos(m.startAngle) - dz * Math.sin(m.startAngle),
      z: dx * Math.sin(m.startAngle) + dz * Math.cos(m.startAngle),
    };
  }

  private resolveObstacles(
    x: number,
    z: number,
    carRadius: number
  ): { x: number; z: number; hit: boolean; hitLabel: string } {
    const obstacles = this.circuit.meta.obstacles;
    let cx = x;
    let cz = z;
    let hit = false;
    let hitLabel = '';

    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (o.kind === 'circle') {
        const dx = cx - o.x;
        const dz = cz - o.z;
        const minDist = o.radius + carRadius;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          if (d < 0.0001) {
            cx = o.x + minDist;
            cz = o.z;
          } else {
            const scale = minDist / d;
            cx = o.x + dx * scale;
            cz = o.z + dz * scale;
          }
          hit = true;
          hitLabel = o.label;
        }
      } else {
        const cosA = Math.cos(o.angle);
        const sinA = Math.sin(o.angle);
        const dx = cx - o.cx;
        const dz = cz - o.cz;
        const lx = dx * cosA - dz * sinA;
        const lz = dx * sinA + dz * cosA;
        const ex = o.halfW + carRadius;
        const ez = o.halfD + carRadius;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const penX = ex - Math.abs(lx);
          const penZ = ez - Math.abs(lz);
          let nlx = lx;
          let nlz = lz;
          if (penX < penZ) {
            nlx = lx >= 0 ? ex : -ex;
          } else {
            nlz = lz >= 0 ? ez : -ez;
          }
          cx = o.cx + nlx * cosA + nlz * sinA;
          cz = o.cz - nlx * sinA + nlz * cosA;
          hit = true;
          hitLabel = o.label;
        }
      }
    }

    return { x: cx, z: cz, hit, hitLabel };
  }

  private persistSettings(): void {
    try {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({
          difficulty: this.difficulty,
          weather: this.weather,
          totalLaps: this.totalLaps,
          trackMode: this.trackMode,
        })
      );
    } catch {
      // Ignore storage access errors
    }
  }

  public toggleDrs(): void {
    if ((this.phase !== 'racing' && this.phase !== 'qualifying') || this.inPit) return;
    if (!this.drsAvailable) {
      this.triggerRadio('DRS locked — wait for back straight zone.', 'gold', false);
      return;
    }
    this.drsActive = !this.drsActive;
    if (this.drsActive) {
      this.triggerRadio('DRS enabled! Rear flap open.', 'green', true);
      this.audio.beep(1200, 85, 'sine', 0.06);
    } else {
      this.triggerRadio('DRS closed.', 'gold', false);
      this.audio.beep(720, 65, 'sine', 0.05);
    }
    this.emitHud(true);
  }

  public toggleCamera(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'tcam' : 'chase';
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud(true);
  }

  private resetPositions(): void {
    this.hidePodium();
    const m = this.circuit.meta;
    this.px = m.startX;
    this.pz = m.startZ;
    this.pAngle = m.startAngle;
    this.pSpeed = 0;
    this.steerVisual = 0;
    this.pSplineT = 0;
    this.pLastSplineT = 0;
    this.tyreWear = 100;
    this.drsAvailable = false;
    this.drsActive = false;
    this.handbrakeActive = false;
    this.drsFlapAngle = 0;
    this.inPit = false;
    this.inPitLane = false;
    this.pitTimer = 0;
    this.pitExitCooldown = 0;
    this.pitHint = false;
    this.lap = 1;
    this.sectorPassed = false;
    this.warnedTyres = false;
    this.offTrack = false;
    this.lastOnTrackX = m.startX;
    this.lastOnTrackZ = m.startZ;
    this.lastOnTrackAngle = m.startAngle;
    this.lastOnTrackT = 0;
    this.offTrackRecoverCooldown = 0;
    this.crashRadioCooldown = 0;
    this.rivalCrashCount = 0;
    this.crashPenaltyTimer = 0;
    this.lightTimer = 0;
    this.lightsLit = 0;
    this.lapStartMs = 0;
    this.totalRaceMs = 0;
    this.playerFinished = false;
    this.nextFinishOrder = 1;
    this.playerFinishOrder = 99;
    this.playerPitStops = 0;
    this.idleTimer = 0;
    this.idleAnchorX = this.px;
    this.idleAnchorZ = this.pz;
    this.retirePromptOpen = false;
    this.retirePausedAtMs = 0;
    this.racePaused = false;
    this.pausedAtMs = 0;
    if (!this.pitFeePending) {
      this.pitFeeStops = 0;
      this.pitFeeAmount = 0;
      this.pitFeePaid = false;
      this.pitFeeTimer = 0;
    }

    const curveLen = Math.max(120, this.circuit.curve.getLength());
    RIVAL_CONFIGS.forEach((cfg, idx) => {
      const r = this.rivals[idx];
      const slotDist = Math.abs(cfg.z);
      const safeT = (1 - Math.min(0.28, slotDist / curveLen)) % 1;
      const pt = this.circuit.curve.getPointAt(safeT);
      const tangent = this.circuit.curve.getTangentAt(safeT).normalize();
      const nx = -tangent.z;
      const nz = tangent.x;
      r.x = pt.x + nx * r.laneOffset;
      r.z = pt.z + nz * r.laneOffset;
      r.angle = Math.atan2(tangent.x, tangent.z);
      r.speed = 0;
      r.t = safeT;
      r.lap = 1;
      r.sectorPassed = false;
      r.finished = false;
      r.finishOrder = 99;
      r.pitLaps = scheduleRivalPitLaps(this.totalLaps, idx);
      r.pittedLaps = [];
      r.inPit = false;
      r.pitStage = 'none';
      r.pitTimer = 0;
      r.pitTag.sprite.visible = false;
      r.rig.root.visible = true;
      r.rig.root.position.set(r.x, 0, r.z);
      r.rig.root.rotation.y = r.angle;
    });

    this.playerRig.root.position.set(this.px, 0, this.pz);
    this.playerRig.root.rotation.y = this.pAngle;
    this.updateStartGantryVisuals();
    _currentLook.set(m.startLineX, 1.4, m.startLineZ);
  }

  private triggerRadio(
    msg: string,
    accent: HudSnapshot['radioAccent'],
    chirp = true,
    speak = true
  ): void {
    this.radioMsg = msg;
    this.radioAccent = accent;
    if (chirp) {
      this.audio.playRadioChirp();
    }
    if (speak) {
      const principal = getPrincipalById(this.equippedPrincipalId);
      this.audio.speakRadio(msg, principal.voicePitch, principal.voiceRate, (speaking) => {
        this.radioSpeaking = speaking;
        this.emitHud(true);
      });
    }
  }

  private findNearestSpline(x: number, z: number): { t: number; dist: number } {
    let bestD2 = Infinity;
    let bestT = 0;
    for (let i = 0; i < this.splinePts.length; i++) {
      const sp = this.splinePts[i];
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestT = sp.t;
      }
    }
    return { t: bestT, dist: Math.sqrt(bestD2) };
  }

  private updateStartGantryVisuals(): void {
    this.circuit.startLightMats.forEach((mat, idx) => {
      const lit = this.phase === 'lights' && idx < this.lightsLit;
      mat.emissiveIntensity = lit ? 3.2 : 0;
      mat.color.set(lit ? '#ff2b2b' : '#2b0909');
    });
  }

  private stepSimulation(dt: number): void {
    const diffCfg = DIFFICULTY_CONFIGS[this.difficulty];
    const stats = this.getStats();

    // Update weather particles anchored around player (or podium stage)
    const wx = this.podiumActive ? 0 : this.px;
    const wz = this.podiumActive ? 0 : this.pz;
    this.weatherParticles.update(dt, wx, wz);

    // 10-second post-race pit crew payment timer runs across every screen
    if (this.pitFeePending) {
      this.pitFeeTimer = Math.max(0, this.pitFeeTimer - dt);
      if (this.pitFeeTimer <= 0) {
        this.chargePendingPitFee();
      }
    }

    if (this.podiumActive && this.podiumStage) {
      this.showcaseTime += dt;
      this.podiumStage.update(dt, this.showcaseTime);
      this.audio.updateEngine(0, false, false, false, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
      return;
    }

    if (this.phase === 'ready' || this.phase === 'quali_results') {
      this.showcaseTime += dt;
      this.updateStartGantryVisuals();
      this.pitCrew.update(dt, 'idle', this.showcaseTime);
      this.rivals.forEach((r) => r.pitCrew.update(dt, 'idle', this.showcaseTime));
      this.audio.updateEngine(0, false, false, false, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
      return;
    }

    if (this.phase === 'garage') {
      this.showcaseTime += dt;
      this.playerRig.root.position.set(this.circuit.meta.pitBoxX, 0, this.circuit.meta.pitBoxZ);
      this.playerRig.root.rotation.y = this.circuit.meta.pitBoxAngle;
      this.pitCrew.update(dt, 'ready', this.showcaseTime);
      this.rivals.forEach((r) => r.pitCrew.update(dt, 'idle', this.showcaseTime));
      this.audio.updateEngine(0, false, false, false, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
      return;
    }

    if (this.phase === 'pitstop') {
      // Race is paused while player chooses which purchased tyre to fit
      this.showcaseTime += dt;
      this.pitCrewActive = true;
      this.circuit.pitBeaconMat.emissiveIntensity = 1.9;
      this.pitCrew.update(dt, 'ready', this.showcaseTime);
      this.audio.updateEngine(0, false, false, true, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
      return;
    }

    if (this.retirePromptOpen) {
      // Race stopped while asking if the stationary player wants to retire
      this.showcaseTime += dt;
      this.audio.updateEngine(0, false, false, true, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
      return;
    }

    if (this.racePaused) {
      // Race manually paused by player
      this.audio.updateEngine(0, false, false, false, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
      return;
    }

    if (this.phase === 'lights') {
      this.lightTimer += dt;
      if (this.lightsLit < 5 && this.lightTimer >= (this.lightsLit + 1) * 0.85) {
        this.lightsLit += 1;
        this.audio.playStartLight();
        this.updateStartGantryVisuals();
      } else if (this.lightsLit === 5 && this.lightTimer >= 5.25) {
        this.lightsLit = 0;
        this.phase = 'racing';
        this.lapStartMs = performance.now();
        this.totalRaceMs = 0;
        this.updateStartGantryVisuals();
        this.triggerRadio('Lights out and away we go!', 'green', false);
        this.audio.playLightsOut();
      }
      this.audio.updateEngine(0.18, true, false, false, true, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      return;
    }

    const dtMs = dt * 1000;
    const isQuali = this.phase === 'qualifying';
    const isActiveDrive = this.phase === 'racing' || isQuali;

    if (this.phase === 'racing') {
      this.totalRaceMs += dtMs;
    } else if (isQuali) {
      this.qualifyingElapsedMs += dtMs;
      this.qualifyingTimeLeftMs = Math.max(0, this.qualifyingTimeLeftMs - dtMs);
      if (this.qualifyingTimeLeftMs <= 0) {
        this.finishQualifying();
        return;
      }
    }

    // Player controls
    const throttle =
      isActiveDrive &&
      (this.keys.has('w') || this.keys.has('arrowup') || this.touchControls.throttle);
    const brake =
      isActiveDrive &&
      (this.keys.has('s') || this.keys.has('arrowdown') || this.touchControls.brake);
    const handbrake =
      isActiveDrive && (this.keys.has(' ') || this.touchControls.handbrake);
    const steerInput =
      isActiveDrive
        ? (this.keys.has('d') || this.keys.has('arrowright') || this.touchControls.right ? 1 : 0) -
          (this.keys.has('a') || this.keys.has('arrowleft') || this.touchControls.left ? 1 : 0)
        : 0;
    this.handbrakeActive = handbrake && !this.inPit && Math.abs(this.pSpeed) > 1.2;

    // Dynamic Pit Box check using circuit.meta
    const m = this.circuit.meta;
    this.pitExitCooldown = Math.max(0, this.pitExitCooldown - dt);
    const distPit = Math.hypot(this.px - m.pitBoxX, this.pz - m.pitBoxZ);
    this.pitHint =
      distPit < 26 &&
      this.pitExitCooldown <= 0 &&
      this.tyreWear < 99 &&
      !this.inPit &&
      this.phase === 'racing';

    this.showcaseTime += dt;
    if (this.inPit) {
      this.pitTimer -= dt;
      this.pitCrewActive = true;
      this.circuit.pitBeaconMat.emissiveIntensity = 1.8;
      this.px = THREE.MathUtils.damp(this.px, m.pitBoxX, 7, dt);
      this.pz = THREE.MathUtils.damp(this.pz, m.pitBoxZ, 7, dt);
      const angDiff = wrapAngle(m.pitBoxAngle - this.pAngle);
      this.pAngle += angDiff * Math.min(1, dt * 7);
      this.pitCrew.update(dt, this.pitTimer < 0.35 ? 'release' : 'servicing', this.showcaseTime);

      if (this.pitTimer <= 0) {
        this.inPit = false;
        this.pitExitCooldown = 3.0;
        this.tyreWear = 100;
        this.warnedTyres = false;
        this.triggerRadio(
          `Green light! ${stats.tyre.shortLabel} tyres fitted — go, go, go!`,
          'green',
          true
        );
        this.audio.playLightsOut();
      }
      this.audio.updateEngine(0, false, false, true, true, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
    } else if (isActiveDrive) {
      this.pitCrewActive = this.tyreWear < 40;
      this.pitCrew.update(dt, this.tyreWear < 40 ? 'ready' : 'idle', this.showcaseTime);
      this.circuit.pitBeaconMat.emissiveIntensity = this.tyreWear < 35 ? 1.4 : 0.65;

      // Nearest track surface check + full 11-bay pit lane exemption
      const nearest = this.findNearestSpline(this.px, this.pz);
      const startLocal = this.worldToStartLocal(this.px, this.pz);
      const inPitLaneApron =
        startLocal.x > m.pitLocalX - 7.5 &&
        startLocal.x < m.pitLocalX + 7.5 &&
        startLocal.z > m.pitLaneStartZ - 12 &&
        startLocal.z < m.pitLaneEndZ + 12;
      const wasInPitLane = this.inPitLane;
      this.inPitLane = inPitLaneApron;
      if (inPitLaneApron && !wasInPitLane && !this.inPit) {
        if (this.pSpeed > 14) {
          this.pSpeed = Math.max(12, Math.min(this.pSpeed * 0.48, 22));
        }
        this.triggerRadio(
          'Your pit stop is at the end of the pit lane.',
          'gold',
          true
        );
      }
      this.offTrack = nearest.dist > ROAD_HALF_WIDTH + 2.2 && !inPitLaneApron;

      // Remember exact point where the player last left the track
      if (!this.offTrack && !inPitLaneApron) {
        this.lastOnTrackX = this.px;
        this.lastOnTrackZ = this.pz;
        this.lastOnTrackAngle = this.pAngle;
        this.lastOnTrackT = nearest.t;
      }

      // If player drives really far away from the track, bring them back where they left
      this.offTrackRecoverCooldown = Math.max(0, this.offTrackRecoverCooldown - dt);
      if (nearest.dist > 58 && !inPitLaneApron && this.offTrackRecoverCooldown <= 0) {
        const pt = this.circuit.curve.getPointAt(this.lastOnTrackT);
        const tan = this.circuit.curve.getTangentAt(this.lastOnTrackT).normalize();
        this.px = THREE.MathUtils.lerp(pt.x, this.lastOnTrackX, 0.55);
        this.pz = THREE.MathUtils.lerp(pt.z, this.lastOnTrackZ, 0.55);
        this.pAngle = Math.atan2(tan.x, tan.z);
        this.pSpeed = 0;
        this.drsActive = false;
        this.handbrakeActive = false;
        this.offTrack = false;
        this.pSplineT = this.lastOnTrackT;
        this.pLastSplineT = this.lastOnTrackT;
        this.offTrackRecoverCooldown = 1.8;
        this.triggerRadio('Too far off track! Brought you back where you left.', 'cyan', true);
      }

      // 2-second stop-in-place crash penalty -> continue from where you crashed
      const penaltyStopped = this.crashPenaltyTimer > 0 && this.phase === 'racing';
      if (penaltyStopped) {
        this.crashPenaltyTimer -= dt;
        this.pSpeed = 0;
        this.drsActive = false;
        this.handbrakeActive = false;
        if (this.crashPenaltyTimer <= 0) {
          this.crashPenaltyTimer = 0;
          this.rivalCrashCount = 0;
          this.triggerRadio('Penalty clear! Continue from here.', 'green', true);
        }
      }

      const wCfg = WEATHER_CONFIGS[this.weather];
      const wetBonus = this.activeTyreId === 'wet' ? wCfg.wetTyreBonus : 0;
      const weatherGrip = Math.max(0.75, Math.min(1.06, wCfg.gripMult + wetBonus));
      const grip = (this.tyreWear < 30 ? diffCfg.gripPenalty : 1.0) * weatherGrip;
      const grassMul = this.offTrack ? stats.offTrackGrip : 1.0;
      const topSpd =
        (stats.topSpeed + (this.drsActive ? stats.drsBonus : 0)) * grip * grassMul;

      if (inPitLaneApron && this.drsActive) {
        this.drsActive = false;
      }

      if (penaltyStopped) {
        this.pSpeed = 0;
      } else if (handbrake) {
        // Space handbrake: hard rear lockup scrub & sharp hairpin rotation
        if (this.drsActive) {
          this.drsActive = false;
        }
        this.pSpeed *= Math.max(0, 1 - dt * (this.offTrack ? 3.4 : 2.7));
      } else if (throttle) {
        this.pSpeed += (topSpd - this.pSpeed) * Math.min(1, dt * stats.accelRate);
      } else if (brake) {
        this.pSpeed += (-16 - this.pSpeed) * Math.min(1, dt * stats.brakeRate);
        if (this.drsActive) {
          this.drsActive = false;
        }
      } else {
        this.pSpeed *= Math.max(0, 1 - dt * (this.offTrack ? 1.8 : 0.85));
      }


      // Right-handed Three.js steering: decreasing Y-rotation turns RIGHT
      if (!penaltyStopped && Math.abs(this.pSpeed) > 0.8) {
        const dirSign = this.pSpeed > 0 ? 1 : -1;
        const hbTurnBoost = handbrake ? 1.72 : 1.0;
        this.pAngle -=
          steerInput * stats.handling * hbTurnBoost * dt * dirSign * (grip < 1 ? 0.86 : 1);
      }

      const prevLocal = startLocal;
      this.px += Math.sin(this.pAngle) * this.pSpeed * dt;
      this.pz += Math.cos(this.pAngle) * this.pSpeed * dt;

      // Touching or crossing the player's pit stop inside the pit lane snaps them back onto their box
      if (this.phase === 'racing' && !this.inPit && this.pitExitCooldown <= 0 && this.tyreWear < 99) {
        const currLocal = this.worldToStartLocal(this.px, this.pz);
        const currInPitApron =
          currLocal.x > m.pitLocalX - 7.5 &&
          currLocal.x < m.pitLocalX + 7.5 &&
          currLocal.z > m.pitLaneStartZ - 12 &&
          currLocal.z < m.pitLaneEndZ + 12;
        const playerBayZ = getPitBayLocalZ(PLAYER_PIT_BAY_INDEX);
        const distPitAfter = Math.hypot(this.px - m.pitBoxX, this.pz - m.pitBoxZ);
        const touchedPitStop =
          (inPitLaneApron || currInPitApron) &&
          (distPit < PIT_TRIGGER_RADIUS || distPitAfter < PIT_TRIGGER_RADIUS);
        const crossedPitStop =
          (inPitLaneApron || currInPitApron) &&
          Math.abs(currLocal.x - m.pitLocalX) < 7.5 &&
          ((prevLocal.z <= playerBayZ && currLocal.z >= playerBayZ) ||
            (prevLocal.z >= playerBayZ && currLocal.z <= playerBayZ));

        if (touchedPitStop || crossedPitStop) {
          this.phase = 'pitstop';
          this.pitStopMenuOpen = true;
          this.pSpeed = 0;
          this.drsActive = false;
          this.handbrakeActive = false;
          this.inPitLane = true;
          this.px = m.pitBoxX;
          this.pz = m.pitBoxZ;
          this.pAngle = m.pitBoxAngle;
          this.playerRig.root.position.set(this.px, 0, this.pz);
          this.playerRig.root.rotation.y = this.pAngle;
          this.triggerRadio('Box, box! Race paused — choose your tyres.', 'gold', true);
          this.audio.updateEngine(0, false, false, true, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
          this.audio.updateSkid(false, 0);
          this.emitHud(true);
          return;
        }
      }

      // Solid collision against pit wall, pit lane building, stadium, gantries, bollards & trees
      const obsRes = this.resolveObstacles(this.px, this.pz, 1.45);
      if (obsRes.hit) {
        this.px = obsRes.x;
        this.pz = obsRes.z;
        const impactSpeed = Math.abs(this.pSpeed);
        if (impactSpeed > 6 && this.crashRadioCooldown <= 0) {
          this.audio.playWallThud(Math.min(1, impactSpeed / 35));
          this.crashRadioCooldown = 2.8;
          this.triggerRadio('Please be careful!', 'red', true);
        } else if (impactSpeed > 3.5) {
          this.audio.playWallThud(Math.min(0.45, impactSpeed / 35));
        }
        this.pSpeed *= 0.58;
      }

      // Safety world boundary far outside track bounds
      const rawPx = this.px;
      const rawPz = this.pz;
      this.px = THREE.MathUtils.clamp(this.px, m.bounds.minX - 110, m.bounds.maxX + 110);
      this.pz = THREE.MathUtils.clamp(this.pz, m.bounds.minZ - 110, m.bounds.maxZ + 110);
      if ((this.px !== rawPx || this.pz !== rawPz) && Math.abs(this.pSpeed) > 10) {
        this.pSpeed *= 0.6;
        if (this.crashRadioCooldown <= 0) {
          this.crashRadioCooldown = 3.2;
          this.triggerRadio('Please be careful!', 'red', true);
          this.audio.beep(95, 110, 'triangle', 0.08);
        }
      }

      // Check 40s inactivity: if player hasn't moved (outside pit service & crash stop), pause and ask to retire
      if (!this.inPit && this.crashPenaltyTimer <= 0) {
        const movedDist = Math.hypot(this.px - this.idleAnchorX, this.pz - this.idleAnchorZ);
        if (movedDist >= 0.45 || Math.abs(this.pSpeed) >= 0.65) {
          this.idleTimer = 0;
          this.idleAnchorX = this.px;
          this.idleAnchorZ = this.pz;
        } else {
          this.idleTimer += dt;
          if (this.idleTimer >= 40) {
            this.idleTimer = 40;
            this.pSpeed = 0;
            this.drsActive = false;
            this.handbrakeActive = false;
            this.retirePromptOpen = true;
            this.retirePausedAtMs = performance.now();
            this.triggerRadio('No movement for 40s — do you want to retire?', 'red', true);
            this.audio.updateEngine(0, false, false, true, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
            this.audio.updateSkid(false, 0);
            this.emitHud(true);
            return;
          }
        }
      } else {
        this.idleTimer = 0;
        this.idleAnchorX = this.px;
        this.idleAnchorZ = this.pz;
      }

      // Spline progress & lap tracking
      this.pLastSplineT = this.pSplineT;
      this.pSplineT = nearest.t;

      // Tyre wear scaled by difficulty, climate, car grip, tyre compound, and handbrake skidding
      if (!isQuali && Math.abs(this.pSpeed) > 5.0) {
        const wCfgWear = WEATHER_CONFIGS[this.weather].tyreWearMult;
        const skidWear = handbrake && Math.abs(this.pSpeed) > 10 ? 1.9 : 0;
        this.tyreWear = Math.max(
          0,
          this.tyreWear - dt * (diffCfg.tyreWearRate * stats.tyreWearMult * wCfgWear + skidWear)
        );
        if (this.tyreWear < 30 && !this.warnedTyres) {
          this.warnedTyres = true;
          this.triggerRadio('Tyres are degrading! Pit crew is ready — box this lap.', 'red', true);
        }
      }

      // Generalized DRS Zone check using spline parameter T
      if (this.pSplineT >= m.drsStartT && this.pSplineT <= m.drsEndT) {
        if (!this.drsAvailable) {
          this.drsAvailable = true;
          this.triggerRadio('DRS zone active! Press E to open flap.', 'green', true);
        }
        this.circuit.drsLineMat.emissiveIntensity = 1.4;
      } else {
        if (this.drsAvailable || this.drsActive) {
          this.drsAvailable = false;
          this.drsActive = false;
        }
        this.circuit.drsLineMat.emissiveIntensity = 0.55;
      }

      // Sector check & lap completion (works on ANY custom closed spline)
      if (this.pSplineT > 0.35 && this.pSplineT < 0.78) {
        this.sectorPassed = true;
      }
      if (this.sectorPassed && this.pLastSplineT > 0.82 && this.pSplineT < 0.16 && !this.playerFinished) {
        this.sectorPassed = false;
        const nowMs = performance.now();
        const completedLapMs = nowMs - this.lapStartMs;
        this.lapStartMs = nowMs;

        if (this.bestLapMs === null || completedLapMs < this.bestLapMs) {
          this.bestLapMs = completedLapMs;
          try {
            window.localStorage.setItem(BEST_LAP_STORAGE_KEY, String(Math.round(completedLapMs)));
          } catch {
            // Safe ignore
          }
        }

        if (isQuali) {
          if (this.qualifyingBestMs === null || completedLapMs < this.qualifyingBestMs) {
            this.qualifyingBestMs = completedLapMs;
          }
          const provPos = this.getQualifyingStandings(false).find((e) => e.isPlayer)?.position ?? 1;
          this.triggerRadio(
            `Quali lap ${(completedLapMs / 1000).toFixed(2)}s — provisional P${provPos}!`,
            provPos === 1 ? 'green' : 'cyan',
            true
          );
        } else if (this.lap >= this.totalLaps) {
          this.playerFinished = true;
          this.playerFinishOrder = this.nextFinishOrder++;
          this.concludeRace();
        } else {
          this.lap += 1;
          const isFinal = this.lap === this.totalLaps;
          this.triggerRadio(
            isFinal ? 'Final lap! Push everything!' : `Lap ${this.lap} of ${this.totalLaps}. Keep pushing!`,
            isFinal ? 'gold' : 'cyan',
            true
          );
        }
      }

      this.audio.updateEngine(
        Math.abs(this.pSpeed) / Math.max(40, stats.topSpeed),
        throttle,
        this.drsActive,
        false,
        true,
        stats.engine.pitchMult,
        stats.engine.filterBoost,
        stats.engine.wave
      );
      this.audio.updateSkid(
        this.handbrakeActive,
        Math.abs(this.pSpeed) / Math.max(20, stats.topSpeed)
      );
    } else if (this.phase === 'finished') {
      // Stop the car immediately at the checkered flag
      this.handbrakeActive = false;
      this.pSpeed = 0;

      if (this.podiumSequence === 'driver_exit' && this.driverExitRig) {
        this.podiumExitTimer += dt;
        const prevStage = this.podiumExitStage;
        this.podiumExitStage = this.driverExitRig.update(
          this.podiumExitTimer,
          this.px,
          this.pz,
          this.pAngle
        );
        if (this.podiumExitStage !== prevStage) {
          if (this.podiumExitStage === 'standing') {
            this.triggerRadio('Standing tall! Head to the podium celebration!', 'gold', true);
          } else if (this.podiumExitStage === 'walking') {
            this.triggerRadio('Heading to the podium ceremony!', 'gold', false);
          }
          this.emitHud(true);
        }
        if (this.podiumExitTimer >= 4.45) {
          this.showPodium(this.podiumPendingTopThree);
          this.audio.playChampagnePop();
          this.emitHud(true);
        }
      }

      this.audio.updateEngine(
        0,
        false,
        false,
        false,
        false,
        stats.engine.pitchMult,
        stats.engine.filterBoost,
        stats.engine.wave
      );
      this.audio.updateSkid(false, 0);
    }

    // Smooth steering visual feedback
    this.steerVisual = THREE.MathUtils.damp(this.steerVisual, steerInput, 10, dt);
    this.crashRadioCooldown = Math.max(0, this.crashRadioCooldown - dt);
    this.rivalPitRadioCooldown = Math.max(0, this.rivalPitRadioCooldown - dt);

    // Update ALL 10 AI Rivals + their individual pit crews (live in BOTH qualifying and race!)
    const curveLen = Math.max(120, this.circuit.curve.getLength());
    const pitFastLocalX = m.pitLocalX - m.pitSide * 3.0;
    this.rivals.forEach((r, idx) => {
      const bay = m.pitBays[r.bayIndex];
      const beaconMat = this.circuit.rivalPitBeaconMats[idx];

      if (r.pitStage !== 'none' && bay) {
        r.inPit = true;
        r.pitTag.sprite.visible = true;
        r.pitTag.sprite.position.y = 4.6 + Math.sin(this.showcaseTime * 6 + idx) * 0.25;
        if (beaconMat) {
          beaconMat.emissiveIntensity = 1.65 + Math.sin(this.showcaseTime * 11 + idx) * 0.85;
        }

        if (r.pitStage === 'entry') {
          const entrySpeed = PIT_LANE_SPEED_LIMIT;
          r.pitLocalZ += entrySpeed * dt;
          r.speed = entrySpeed;
          const distToBay = bay.localZ - r.pitLocalZ;
          const targetLocalX = distToBay < 14 ? m.pitLocalX : pitFastLocalX;
          const targetWorld = this.startLocalToWorld(targetLocalX, r.pitLocalZ);
          const moveAngle = Math.atan2(targetWorld.x - r.x, targetWorld.z - r.z);
          r.angle += wrapAngle(moveAngle - r.angle) * Math.min(1, dt * 7);
          r.x = THREE.MathUtils.damp(r.x, targetWorld.x, 6.5, dt);
          r.z = THREE.MathUtils.damp(r.z, targetWorld.z, 6.5, dt);

          r.pitCrew.update(dt, 'ready', this.showcaseTime);

          if (r.pitLocalZ >= bay.localZ) {
            r.pitLocalZ = bay.localZ;
            r.pitStage = 'service';
            r.pitTimer =
              this.difficulty === 'mad_max'
                ? 0.95 + (idx % 3) * 0.2
                : this.difficulty === 'max_playing'
                ? 1.35 + (idx % 3) * 0.25
                : 3.8 + (idx % 3) * 0.45;
            r.speed = 0;
          }
        } else if (r.pitStage === 'service') {
          r.pitTimer -= dt;
          r.x = THREE.MathUtils.damp(r.x, bay.x, 8, dt);
          r.z = THREE.MathUtils.damp(r.z, bay.z, 8, dt);
          r.angle += wrapAngle(bay.angle - r.angle) * Math.min(1, dt * 8);
          r.speed = 0;

          r.pitCrew.update(dt, r.pitTimer < 0.5 ? 'release' : 'servicing', this.showcaseTime);

          if (r.pitTimer <= 0) {
            r.pitStage = 'exit';
            r.pitLocalZ = bay.localZ;
          }
        } else if (r.pitStage === 'exit') {
          const exitSpeed =
            this.difficulty === 'mad_max'
              ? PIT_LANE_SPEED_LIMIT * 1.75
              : this.difficulty === 'max_playing'
              ? PIT_LANE_SPEED_LIMIT * 1.45
              : PIT_LANE_SPEED_LIMIT;
          r.pitLocalZ += exitSpeed * dt;
          r.speed = exitSpeed;
          const distFromBay = r.pitLocalZ - bay.localZ;
          const mergeOut = Math.max(0, (r.pitLocalZ - (m.pitLaneEndZ - 14)) / 20);
          const targetLocalX =
            distFromBay < 10
              ? THREE.MathUtils.lerp(m.pitLocalX, pitFastLocalX, distFromBay / 10)
              : THREE.MathUtils.lerp(pitFastLocalX, r.laneOffset, Math.min(1, mergeOut));
          const targetWorld = this.startLocalToWorld(targetLocalX, r.pitLocalZ);
          const moveAngle = Math.atan2(targetWorld.x - r.x, targetWorld.z - r.z);
          r.angle += wrapAngle(moveAngle - r.angle) * Math.min(1, dt * 7);
          r.x = THREE.MathUtils.damp(r.x, targetWorld.x, 7, dt);
          r.z = THREE.MathUtils.damp(r.z, targetWorld.z, 7, dt);

          r.pitCrew.update(dt, 'idle', this.showcaseTime);

          if (r.pitLocalZ >= m.pitLaneEndZ + 6) {
            r.pitStage = 'none';
            r.inPit = false;
            r.pitTag.sprite.visible = false;
            r.t = Math.min(0.28, (m.pitLaneEndZ + 6) / curveLen);
            r.speed =
              r.baseSpeed *
              diffCfg.aiSpeedMultiplier *
              (this.difficulty === 'mad_max'
                ? 1.04
                : this.difficulty === 'max_playing'
                ? 0.94
                : 0.72);
          }
        }

        // Keep minimap/spline progress accurate while moving through pit lane
        if (r.pitStage !== 'service') {
          const rPitRes = this.resolveObstacles(r.x, r.z, 1.4);
          if (rPitRes.hit) {
            r.x = rPitRes.x;
            r.z = rPitRes.z;
            r.speed *= 0.72;
          }
        }
        r.t = Math.min(0.25, Math.max(0, r.pitLocalZ / curveLen));
        r.rig.root.position.set(r.x, 0, r.z);
        r.rig.root.rotation.y = r.angle;
        const pitWheelSpin = r.speed * dt * 2.1;
        for (const w of r.rig.wheels) {
          w.rotation.x += pitWheelSpin;
        }
        return;
      }

      r.pitTag.sprite.visible = false;
      if (beaconMat) {
        beaconMat.emissiveIntensity = 0.18;
      }

      // Rival's own crew stands ready if rival is scheduled to pit on this lap & nearing pit entry
      const crewReady =
        this.phase === 'racing' &&
        !r.finished &&
        r.pitLaps.includes(r.lap) &&
        !r.pittedLaps.includes(r.lap) &&
        r.t > 0.78;
      r.pitCrew.update(dt, crewReady ? 'ready' : 'idle', this.showcaseTime);

      const isMadMax = this.difficulty === 'mad_max';
      const isMax = this.difficulty === 'max_playing';
      const playerMaxPossibleSpd = stats.topSpeed + stats.drsBonus;
      // Forward delta along closed loop from rival -> player (0..0.5 means player is ahead of rival)
      let deltaToPlayer = this.pSplineT - r.t;
      if (deltaToPlayer > 0.5) deltaToPlayer -= 1;
      if (deltaToPlayer < -0.5) deltaToPlayer += 1;

      let pacedBase = isQuali
        ? r.baseSpeed * diffCfg.aiSpeedMultiplier * (isMadMax ? 1.14 : isMax ? 1.04 : 0.92) * r.qualiPaceMult
        : r.baseSpeed * diffCfg.aiSpeedMultiplier;

      if (isMadMax) {
        if (stats.engine.madMaxCapable) {
          // With the Mad Max hyper-engine equipped, keep rivals fiercely fast but legitimately overtaked
          if (!isQuali && !r.finished && !this.inPit) {
            if (deltaToPlayer > -0.015 && deltaToPlayer < 0.16) {
              pacedBase *= 1.07;
            } else if (deltaToPlayer < -0.015 && deltaToPlayer > -0.065) {
              pacedBase *= 1.03;
            }
          }
        } else {
          // Without the Mad Max engine, rivals stay faster than the player's car and surge hard to overtake
          const madMinSpeed = playerMaxPossibleSpd * (1.14 + (9 - idx) * 0.018);
          pacedBase = Math.max(pacedBase, madMinSpeed);
          if (!isQuali && !r.finished && !this.inPit) {
            if (deltaToPlayer > -0.015 && deltaToPlayer < 0.2) {
              // Slingshot overtake surge whenever closing on or hunting down the player
              pacedBase *= 1.16;
            } else if (deltaToPlayer < -0.015 && deltaToPlayer > -0.08) {
              // Hard acceleration defending the lead right in front of the player
              pacedBase *= 1.08;
            }
          }
        }
      }

      const targetSpeed = this.phase === 'finished' ? pacedBase * 0.45 : pacedBase;
      r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, isMadMax ? 6.5 : isMax ? 4.2 : 2.2, dt);

      const prevT = r.t;
      r.t = (r.t + (r.speed * dt) / curveLen) % 1;

      if (r.t > 0.42 && r.t < 0.78) {
        r.sectorPassed = true;
      }
      if (r.sectorPassed && prevT > 0.85 && r.t < 0.15) {
        r.sectorPassed = false;
        if (isQuali) {
          const completed = this.qualifyingElapsedMs - r.qualiLapStartMs;
          r.qualiLapStartMs = this.qualifyingElapsedMs;
          if (completed > 4000) {
            if (r.qualiBestMs === null || completed < r.qualiBestMs) {
              r.qualiBestMs = Math.round(completed);
              if (r.qualiBestMs < this.qualifyingTargetMs) {
                this.qualifyingTargetMs = r.qualiBestMs;
              }
            }
          }
          // Vary pace slightly for next flying lap
          r.qualiPaceMult = 0.92 + Math.random() * 0.12;
        } else if (!r.finished && this.phase === 'racing') {
          if (r.lap >= this.totalLaps) {
            r.finished = true;
            r.finishOrder = this.nextFinishOrder++;
            if (r.finishOrder === 1 && !this.playerFinished) {
              this.triggerRadio(
                `${r.name} crossed the line P1! Keep going to finish your race!`,
                'cyan',
                false
              );
            }
          } else {
            r.lap += 1;
          }
        }
      }

      // Scheduled individual rival pit stop — visibly drives down the pit lane into their OWN bay
      if (
        this.phase === 'racing' &&
        !r.finished &&
        r.pitLaps.includes(r.lap) &&
        !r.pittedLaps.includes(r.lap) &&
        r.t >= 0.002 &&
        r.t <= 0.06 &&
        bay
      ) {
        const localPos = this.worldToStartLocal(r.x, r.z);
        if (localPos.z < bay.localZ - 2) {
          r.pittedLaps.push(r.lap);
          r.inPit = true;
          r.pitStage = 'entry';
          r.pitLocalZ = Math.max(m.pitLaneStartZ + 2, localPos.z);
          if (this.rivalPitRadioCooldown <= 0) {
            this.rivalPitRadioCooldown = 4.2;
            this.triggerRadio(`${r.name} pitting at Bay ${r.bayIndex + 1}!`, 'cyan', false);
          }
        }
      }

      const pt = this.circuit.curve.getPointAt(r.t);
      const tangent = this.circuit.curve.getTangentAt(r.t).normalize();
      const nx = -tangent.z;
      const nz = tangent.x;

      let dynamicLaneOffset = r.laneOffset;
      if (isMadMax && isActiveDrive && !this.inPit) {
        const playerLat = (this.px - pt.x) * nx + (this.pz - pt.z) * nz;
        if (deltaToPlayer > -0.025 && deltaToPlayer < 0.11) {
          // Pull out sharply to the open side to dive past the player
          const passSide = playerLat >= 0 ? -1 : 1;
          dynamicLaneOffset = THREE.MathUtils.clamp(
            playerLat + passSide * 4.8,
            -ROAD_HALF_WIDTH + 3.2,
            ROAD_HALF_WIDTH - 3.2
          );
        } else if (deltaToPlayer <= -0.025 && deltaToPlayer > -0.075) {
          // Defend the line hard right ahead of the player
          dynamicLaneOffset = THREE.MathUtils.clamp(
            THREE.MathUtils.lerp(r.laneOffset, playerLat, 0.55),
            -ROAD_HALF_WIDTH + 3.2,
            ROAD_HALF_WIDTH - 3.2
          );
        }
      }

      const tx = pt.x + nx * dynamicLaneOffset;
      const tz = pt.z + nz * dynamicLaneOffset;

      const targetAng = Math.atan2(tangent.x, tangent.z);
      const diff = wrapAngle(targetAng - r.angle);
      r.angle += diff * Math.min(1, dt * (isMadMax ? 9.5 : 6.5));
      r.x = THREE.MathUtils.damp(r.x, tx, isMadMax ? 7.8 : 5, dt);
      r.z = THREE.MathUtils.damp(r.z, tz, isMadMax ? 7.8 : 5, dt);

      // Player-to-rival collision — ONLY penalize if the USER drives into the rival (never when rival hits user!)
      const dx = this.px - r.x;
      const dz = this.pz - r.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01 && dist < 3.4 && isActiveDrive && !this.inPit) {
        // Compute player heading & relative closing speed toward the rival
        const toRivalX = (r.x - this.px) / dist;
        const toRivalZ = (r.z - this.pz) / dist;
        const pFwdX = Math.sin(this.pAngle);
        const pFwdZ = Math.cos(this.pAngle);
        const playerFacingRival = pFwdX * toRivalX + pFwdZ * toRivalZ;
        const pVx = pFwdX * this.pSpeed;
        const pVz = pFwdZ * this.pSpeed;
        const rVx = Math.sin(r.angle) * r.speed;
        const rVz = Math.cos(r.angle) * r.speed;
        const playerClosingSpeed = (pVx - rVx) * toRivalX + (pVz - rVz) * toRivalZ;
        const userCausedCrash =
          this.pSpeed > 8 && playerFacingRival > 0.35 && playerClosingSpeed > 2.0;

        // Always separate the two cars physically so they don't clip through each other
        const push = (3.4 - dist) * 0.5;
        const ux = dx / dist;
        const uz = dz / dist;
        this.px += ux * push;
        this.pz += uz * push;

        if (userCausedCrash) {
          this.pSpeed *= 0.92;
          if (this.crashRadioCooldown <= 0 && this.crashPenaltyTimer <= 0) {
            this.crashRadioCooldown = 2.6;
            if (this.phase === 'racing') {
              const maxCrashes = stats.maxCrashes;
              this.rivalCrashCount += 1;
              if (this.rivalCrashCount >= maxCrashes) {
                this.crashPenaltyTimer = 2.0;
                this.pSpeed = 0;
                this.drsActive = false;
                this.handbrakeActive = false;
                this.triggerRadio(
                  `Penalty! ${this.rivalCrashCount}/${maxCrashes} crashes — stopped for 2s!`,
                  'red',
                  true
                );
                this.audio.beep(85, 160, 'sawtooth', 0.09);
              } else {
                this.triggerRadio(
                  `Please be careful! (Crash ${this.rivalCrashCount}/${maxCrashes})`,
                  'red',
                  true
                );
                this.audio.beep(95, 110, 'triangle', 0.08);
              }
            } else {
              this.triggerRadio('Please be careful!', 'red', true);
              this.audio.beep(95, 110, 'triangle', 0.08);
            }
          }
        }
      }

      const rObsRes = this.resolveObstacles(r.x, r.z, 1.4);
      if (rObsRes.hit) {
        r.x = rObsRes.x;
        r.z = rObsRes.z;
        r.speed *= 0.72;
      }

      r.rig.root.position.set(r.x, 0, r.z);
      r.rig.root.rotation.y = r.angle;
      const wheelSpin = r.speed * dt * 2.1;
      for (const w of r.rig.wheels) {
        w.rotation.x += wheelSpin;
      }
    });

    // Final obstacle clamp for player so rival contact can never shove the car through a wall or tree
    if (isActiveDrive && !this.inPit) {
      const pFinalRes = this.resolveObstacles(this.px, this.pz, 1.45);
      if (pFinalRes.hit) {
        this.px = pFinalRes.x;
        this.pz = pFinalRes.z;
      }
    }

    // Update Player 3D rig
    this.playerRig.root.position.set(this.px, 0, this.pz);
    this.playerRig.root.rotation.y = this.pAngle;

    const targetFlap = this.drsActive ? -0.68 : 0;
    this.drsFlapAngle = THREE.MathUtils.damp(this.drsFlapAngle, targetFlap, 14, dt);
    this.playerRig.drsFlap.rotation.x = this.drsFlapAngle;
    this.playerRig.drsLightMat.color.set(this.drsActive ? '#34d399' : '#f8fafc');
    this.playerRig.drsLightMat.emissive.set(this.drsActive ? '#10b981' : '#000000');
    this.playerRig.drsLightMat.emissiveIntensity = this.drsActive ? 1.5 : 0;
    this.playerRig.rainLightMat.emissiveIntensity = brake || this.handbrakeActive ? 3.0 : 0.6;

    const pWheelSpin = this.pSpeed * dt * 2.1;
    for (const w of this.playerRig.wheels) {
      w.rotation.x += pWheelSpin;
    }
    for (const fp of this.playerRig.frontWheelPivots) {
      fp.rotation.y = -this.steerVisual * 0.32;
    }

    // Follow player with directional key light for crisp shadows
    this.keyLight.position.set(this.px + 65, 110, this.pz + 45);
    this.keyLight.target.position.set(this.px, 0, this.pz);
  }

  private updateCamera(dt: number): void {
    const sinA = Math.sin(this.pAngle);
    const cosA = Math.cos(this.pAngle);

    if (this.podiumSequence === 'driver_exit' && this.driverExitRig) {
      // Low cinematic camera framing the stopped car as the driver climbs out, stands, and walks to podium
      const walkProgress = Math.max(0, Math.min(1, (this.podiumExitTimer - 2.6) / 1.8));
      const localCamX = 6.8 + walkProgress * 1.6;
      const localCamZ = 4.6 + walkProgress * 2.8;
      const camX = this.px + localCamX * cosA + localCamZ * sinA;
      const camZ = this.pz - localCamX * sinA + localCamZ * cosA;
      _camDesired.set(camX, 2.35 + walkProgress * 0.4, camZ);
      _lookDesired.set(
        this.driverExitRig.root.position.x * 0.65 + this.px * 0.35,
        1.15,
        this.driverExitRig.root.position.z * 0.65 + this.pz * 0.35
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-4.2 * dt));
      _currentLook.lerp(_lookDesired, 1 - Math.exp(-6.0 * dt));
      this.camera.lookAt(_currentLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.podiumActive) {
      // Hero celebrating orbit camera framing P1/P2/P3 podium, trophies & champagne spray!
      const orbit = Math.sin(this.showcaseTime * 0.38) * 0.36;
      const radius = 14.2 + Math.cos(this.showcaseTime * 0.25) * 1.1;
      _camDesired.set(
        Math.sin(orbit) * radius,
        4.6 + Math.sin(this.showcaseTime * 0.5) * 0.4,
        Math.cos(orbit) * radius
      );
      _lookDesired.set(0, 3.0, -0.4);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3.2 * dt));
      _currentLook.lerp(_lookDesired, 1 - Math.exp(-4.0 * dt));
      this.camera.lookAt(_currentLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.phase === 'ready' || this.phase === 'quali_results') {
      // Sweeping grid showcase behind the F1 cars & 5-light start gantry on ANY track
      const angle = Math.sin(this.showcaseTime * 0.24) * 0.42;
      const camWorld = this.startLocalToWorld(Math.sin(angle) * 16.5, -18 - Math.cos(angle) * 4);
      const lookWorld = this.startLocalToWorld(0, 12);
      _camDesired.set(camWorld.x, 6.2 + Math.sin(this.showcaseTime * 0.4) * 0.5, camWorld.z);
      _lookDesired.set(lookWorld.x, 2.0, lookWorld.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3.5 * dt));
      _currentLook.lerp(_lookDesired, 1 - Math.exp(-4 * dt));
      this.camera.lookAt(_currentLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.phase === 'garage' || this.phase === 'pitstop') {
      // Pit-box showcase framing car, crew & custom team fascia sign on EITHER pit side
      const m = this.circuit.meta;
      const playerBayZ = getPitBayLocalZ(PLAYER_PIT_BAY_INDEX);
      const sway = Math.sin(this.showcaseTime * 0.35) * 2.2;
      const camWorld = this.startLocalToWorld(m.pitLocalX - m.pitSide * 8.8, playerBayZ + 6.4 + sway);
      const lookWorld = this.startLocalToWorld(m.pitLocalX + m.pitSide * 1.5, playerBayZ - 0.5);
      _camDesired.set(camWorld.x, 3.3, camWorld.z);
      _lookDesired.set(lookWorld.x, 1.45, lookWorld.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
      _currentLook.lerp(_lookDesired, 1 - Math.exp(-6 * dt));
      this.camera.lookAt(_currentLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const stats = this.getStats();

    if (this.cameraMode === 'tcam') {
      // Cockpit overhead T-cam perspective
      _camDesired.set(this.px - sinA * 0.45, 1.52, this.pz - cosA * 0.45);
      _lookDesired.set(this.px + sinA * 28, 1.05, this.pz + cosA * 28);
      this.camera.position.copy(_camDesired);
      _currentLook.copy(_lookDesired);
      this.camera.lookAt(_currentLook);
      const targetFov = 68 + (Math.abs(this.pSpeed) / Math.max(45, stats.topSpeed)) * 14 + (this.drsActive ? 5 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Smooth third-person chase camera with speed FOV widening (raised slightly in pit lane for clear sightlines)
    const camDist = this.inPitLane ? 12.2 : 11.4 + (this.drsActive ? 0.9 : 0);
    const camHeight = this.inPitLane ? 5.4 : 4.35;
    _camDesired.set(this.px - sinA * camDist, camHeight, this.pz - cosA * camDist);
    _lookDesired.set(this.px + sinA * 10.5, 1.35, this.pz + cosA * 10.5);

    const dampFactor = 1 - Math.exp(-8.5 * dt);
    this.camera.position.lerp(_camDesired, dampFactor);
    _currentLook.lerp(_lookDesired, 1 - Math.exp(-10 * dt));
    this.camera.lookAt(_currentLook);

    const targetFov = 60 + (Math.abs(this.pSpeed) / Math.max(45, stats.topSpeed)) * 15 + (this.drsActive ? 6 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private getStandings(): RaceResultEntry[] {
    const entries = [
      {
        name: `${this.team.name.trim() || 'Your Team'} #${this.team.number}`,
        color: this.team.primaryColor,
        isPlayer: true,
        finished: this.playerFinished,
        finishOrder: this.playerFinishOrder,
        progress: this.lap + (this.pSplineT > 0.94 && !this.sectorPassed ? 0 : this.pSplineT),
      },
      ...this.rivals.map((r) => ({
        name: r.name,
        color: r.color,
        isPlayer: false,
        finished: r.finished,
        finishOrder: r.finishOrder,
        progress: r.lap + (r.t > 0.94 && r.lap === 1 ? r.t - 1 : r.t),
      })),
    ];

    entries.sort((a, b) => {
      if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });

    return entries.map((e, idx) => ({
      name: e.name,
      color: e.color,
      isPlayer: e.isPlayer,
      position: idx + 1,
      finished: e.finished,
    }));
  }

  private chargePendingPitFee(): void {
    if (!this.pitFeePending) return;
    const fee = this.pitFeeAmount;
    const stops = this.pitFeeStops;
    this.pitFeePending = false;
    this.pitFeeTimer = 0;
    this.pitFeePaid = true;
    const paid = Math.min(this.cash, fee);
    this.cash = Math.max(0, this.cash - paid);
    this.persistEconomy();
    if (paid > 0) {
      this.audio.playPurchase();
    }
    this.triggerRadio(
      `Paid pit crew ${formatMoney(paid)} (${stops} pit ${stops === 1 ? 'stop' : 'stops'} × ${formatMoney(PIT_CREW_FEE_PER_STOP)}).`,
      'gold',
      true
    );
    this.emitHud(true);
  }

  private concludeRace(): void {
    if (this.phase === 'finished') return;
    // Settle any previous race's pending pit crew fee before crediting new prize money
    if (this.pitFeePending) {
      this.chargePendingPitFee();
    }
    this.phase = 'finished';
    this.pSpeed = 0; // Stop the car immediately on crossing the checkered flag
    this.drsActive = false;
    this.handbrakeActive = false;
    this.crashPenaltyTimer = 0;
    const pos = this.getPlayerPosition();
    const stats = this.getStats();
    const payout = calculateRacePayout(
      pos,
      this.difficulty,
      this.totalLaps,
      this.cash,
      stats.principal.prizeBonusMult
    );
    this.cash = payout.newBalance;
    this.lastPayout = payout;
    this.persistEconomy();

    // Schedule pit crew payment 10 seconds after the race finishes (scaled per pit stop & Team Principal discount)
    this.pitFeeStops = this.playerPitStops;
    this.pitFeeAmount = Math.round(
      this.playerPitStops * PIT_CREW_FEE_PER_STOP * stats.principal.pitFeeDiscountMult
    );
    this.pitFeePaid = false;
    if (this.pitFeeAmount > 0) {
      this.pitFeePending = true;
      this.pitFeeTimer = 10.0;
    } else {
      this.pitFeePending = false;
      this.pitFeeTimer = 0;
    }

    const standings = this.getStandings();
    const isPodium = pos <= 3;
    if (isPodium) {
      this.startDriverExitSequence(standings.slice(0, 3));
    }
    const feeNote =
      this.pitFeeAmount > 0
        ? ` Pit crew fee ${formatMoney(this.pitFeeAmount)} due in 10s.`
        : '';
    if (pos === 1) {
      this.triggerRadio(
        `Checkered flag! You finished P1 — Champion! Out of the car for the champagne celebration! (+${formatMoney(payout.totalEarned)})${feeNote}`,
        'gold',
        false
      );
    } else if (isPodium) {
      this.triggerRadio(
        `Checkered flag! You finished P${pos} — Podium! Out of the car for the champagne celebration! (+${formatMoney(payout.totalEarned)})${feeNote}`,
        'gold',
        false
      );
    } else {
      this.triggerRadio(
        `Checkered flag! You finished P${pos}! Earned +${formatMoney(payout.totalEarned)}.${feeNote}`,
        'gold',
        false
      );
    }
    this.audio.playFinishFanfare();
    this.emitHud(true);
  }

  private getPlayerPosition(): number {
    const found = this.getStandings().find((s) => s.isPlayer);
    return found ? found.position : 1;
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 65) return;
    this.lastHudEmit = now;

    const stats = this.getStats();
    const absSpeed = Math.abs(this.pSpeed);
    const speedKmh = Math.round(absSpeed * PLAYER_CONFIG.speedToKmh);
    const maxKmh = Math.round((stats.topSpeed + stats.drsBonus) * PLAYER_CONFIG.speedToKmh);
    const gear = this.pSpeed < -1 ? -1 : Math.max(1, Math.min(8, Math.ceil((speedKmh / Math.max(120, maxKmh * 0.92)) * 8)));
    const rpmRatio = Math.min(1, ((speedKmh % 48) / 48) * 0.72 + (absSpeed / Math.max(45, stats.topSpeed)) * 0.35);

    const standings = this.getStandings();
    const playerStanding = standings.find((s) => s.isPlayer)?.position ?? 1;
    const qualiStanding =
      this.phase === 'qualifying'
        ? this.getQualifyingStandings(false).find((e) => e.isPlayer)?.position ?? 1
        : this.qualifyingResults.find((e) => e.isPlayer)?.position ?? 1;
    const rivalsInPit = this.rivals.filter((r) => r.inPit).length;

    this.onHudUpdate({
      phase: this.phase,
      speedKmh,
      gear,
      rpmRatio,
      lap: this.lap,
      totalLaps: this.totalLaps,
      difficulty: this.difficulty,
      weather: this.weather,
      trackMode: this.trackMode,
      team: { ...this.team },
      position: playerStanding,
      totalCars: this.rivals.length + 1,
      tyreWear: Math.round(this.tyreWear),
      drsAvailable: this.drsAvailable,
      drsActive: this.drsActive,
      handbrakeActive: this.handbrakeActive,
      inPit: this.inPit,
      inPitLane: this.inPitLane,
      pitTimer: Math.max(0, this.pitTimer),
      pitHint: this.pitHint,
      pitCrewActive: this.pitCrewActive,
      lightsLit: this.lightsLit,
      radioMsg: this.radioMsg,
      radioAccent: this.radioAccent,
      lapTimeMs: this.phase === 'racing' || this.phase === 'qualifying' ? now - this.lapStartMs : 0,
      bestLapMs: this.bestLapMs,
      totalRaceMs: this.totalRaceMs,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      offTrack: this.offTrack,
      cash: this.cash,
      ownedCarIds: [...this.ownedCarIds],
      ownedEngineIds: [...this.ownedEngineIds],
      equippedCarId: this.equippedCarId,
      equippedEngineId: this.equippedEngineId,
      ownedTyreIds: [...this.ownedTyreIds],
      activeTyreId: this.activeTyreId,
      ownedAccessoryIds: [...this.ownedAccessoryIds],
      equippedAccessoryIds: { ...this.equippedAccessoryIds },
      ownedPrincipalIds: [...this.ownedPrincipalIds],
      equippedPrincipalId: this.equippedPrincipalId,
      maxPlayingUnlocked: this.maxPlayingUnlocked,
      madMaxUnlocked: this.madMaxUnlocked,
      racePaused: this.racePaused,
      radioSpeaking: this.radioSpeaking,
      qualifyingTimeLeftMs: this.qualifyingTimeLeftMs,
      qualifyingBestMs: this.qualifyingBestMs,
      qualifyingTargetMs: this.qualifyingTargetMs,
      qualifyingResults: this.qualifyingResults,
      qualiPosition: qualiStanding,
      rivalCrashCount: this.rivalCrashCount,
      maxCrashes: stats.maxCrashes,
      crashPenaltyTimer: Math.max(0, this.crashPenaltyTimer),
      pitStopMenuOpen: this.pitStopMenuOpen,
      rivalsInPit,
      lastPayout: this.lastPayout,
      podiumSequence: this.podiumSequence,
      podiumExitStage: this.podiumExitStage,
      pitStopsCount:
        this.phase === 'finished' || this.pitFeePending || this.pitFeePaid
          ? this.pitFeeStops
          : this.playerPitStops,
      pitFeePending: this.pitFeePending,
      pitFeeCountdown: Math.ceil(this.pitFeeTimer),
      pitFeeAmount: this.pitFeeAmount,
      pitFeePaid: this.pitFeePaid,
      retirePromptOpen: this.retirePromptOpen,
      results: standings,
      minimapCars: [
        { id: 'player', x: this.px, z: this.pz, angle: this.pAngle, color: this.team.primaryColor, isPlayer: true },
        ...this.rivals.map((r) => ({
          id: r.id,
          x: r.x,
          z: r.z,
          angle: r.angle,
          color: r.color,
          isPlayer: false,
          inPit: r.inPit,
        })),
      ],
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (!this.contextLost) {
      this.stepSimulation(dt);
      this.updateCamera(dt);
      this.renderer.render(this.scene, this.camera);
    }

    this.emitHud(false);
    this.scheduleNextTick();
  };

  public getTrackOutline(): { x: number; z: number }[] {
    return this.circuit.samplePoints.map((p) => {
      _tmpPos.copy(p);
      return { x: _tmpPos.x, z: _tmpPos.z };
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.playerRig.dispose();
    this.pitCrew.dispose();
    this.rivals.forEach((r) => {
      r.rig.dispose();
      r.pitCrew.dispose();
      r.pitTag.dispose();
    });
    this.circuit.dispose();
    this.circuitEnv.dispose();
    this.weatherParticles.dispose();
    this.podiumStage?.dispose();
    this.driverExitRig?.dispose();
    this.shadowTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
