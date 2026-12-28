import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RaceAudio } from './audio';
import {
  buildCircuitEnvironment,
  buildCircuitScene,
  createF1CarMesh,
  createPitCrew,
  type CircuitBuild,
  type F1CarRig,
  type PitCrewRig,
} from './models';
import { createContactShadowTexture } from './textures';
import {
  calculateRacePayout,
  CAR_CATALOG,
  clampLaps,
  DEFAULT_CUSTOM_WAYPOINTS,
  DEFAULT_LAPS,
  DEFAULT_TEAM_CONFIG,
  DIFFICULTY_CONFIGS,
  ENGINE_CATALOG,
  formatMoney,
  getCarById,
  getCombinedCarStats,
  getEngineById,
  MIN_CUSTOM_WAYPOINTS,
  PIT_MAX_ENTRY_SPEED,
  PIT_TRIGGER_RADIUS,
  PLAYER_CONFIG,
  RIVAL_CONFIGS,
  ROAD_HALF_WIDTH,
  STARTING_CASH,
  TRACK_WAYPOINTS,
  type CameraMode,
  type Difficulty,
  type GamePhase,
  type HudSnapshot,
  type RacePayoutBreakdown,
  type RaceResultEntry,
  type TeamConfig,
  type TrackMeta,
  type TrackMode,
  type TrackWaypoint,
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
  rig: F1CarRig;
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
  private circuitEnv: { dispose: () => void };
  private circuit: CircuitBuild;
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
  private pitTimer = 0;
  private pitHint = false;
  private lap = 1;
  private totalLaps = DEFAULT_LAPS;
  private difficulty: Difficulty = 'pro';
  private trackMode: TrackMode = 'normal';
  private customWaypoints: TrackWaypoint[] = DEFAULT_CUSTOM_WAYPOINTS.map((p) => ({ ...p }));
  private team: TeamConfig = { ...DEFAULT_TEAM_CONFIG };
  private cash = STARTING_CASH;
  private ownedCarIds: string[] = [CAR_CATALOG[0].id];
  private ownedEngineIds: string[] = [ENGINE_CATALOG[0].id];
  private equippedCarId = CAR_CATALOG[0].id;
  private equippedEngineId = ENGINE_CATALOG[0].id;
  private lastPayout: RacePayoutBreakdown | null = null;
  private pitCrewActive = false;
  private sectorPassed = false;
  private warnedTyres = false;
  private offTrack = false;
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
          totalLaps?: number;
          trackMode?: TrackMode;
        };
        if (parsed.difficulty === 'rookie' || parsed.difficulty === 'pro' || parsed.difficulty === 'legend') {
          this.difficulty = parsed.difficulty;
        }
        if (typeof parsed.totalLaps === 'number' && Number.isFinite(parsed.totalLaps)) {
          this.totalLaps = clampLaps(parsed.totalLaps);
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
      }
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

    // Scene & fog matching horizon
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9ec5e6');
    this.scene.fog = new THREE.FogExp2('#b9d6ee', 0.0021);

    // Studio RoomEnvironment for realistic metallic & clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 1100);

    // Warm/cool 3-point outdoor lighting rig
    const hemi = new THREE.HemisphereLight('#bfe0ff', '#315938', 0.92);
    this.scene.add(hemi);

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

    const rimLight = new THREE.DirectionalLight('#b0d4ff', 0.65);
    rimLight.position.set(-90, 45, -120);
    this.scene.add(rimLight);

    // Build permanent environment + initial track & pit crew
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.circuitEnv = buildCircuitEnvironment(this.scene, this.maxAniso);

    const activeWaypoints = this.trackMode === 'custom' ? this.customWaypoints : TRACK_WAYPOINTS;
    this.circuit = buildCircuitScene(
      this.scene,
      this.maxAniso,
      activeWaypoints,
      this.trackMode === 'custom',
      this.team
    );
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
        laneOffset: idx % 2 === 0 ? -4.2 : 4.2,
        lap: 1,
        sectorPassed: false,
        finished: false,
        finishOrder: 99,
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

  public startRace(): void {
    this.audio.unlock();
    this.resetPositions();
    this.lastPayout = null;
    this.phase = 'lights';
    this.lightTimer = 0;
    this.lightsLit = 0;
    this.radioMsg = `Wait for the 5 red lights... (${DIFFICULTY_CONFIGS[this.difficulty].label} · ${this.totalLaps}L)`;
    this.radioAccent = 'red';
    this.emitHud(true);
  }

  public openGarage(): void {
    if (this.phase === 'garage') return;
    this.prevPhaseBeforeGarage = this.phase === 'finished' ? 'ready' : this.phase;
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
    if (this.prevPhaseBeforeGarage === 'racing') {
      // Restore active racing position
      this.playerRig.root.position.set(this.px, 0, this.pz);
      this.playerRig.root.rotation.y = this.pAngle;
      this.phase = 'racing';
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
    this.difficulty = next;
    this.persistSettings();
    this.emitHud(true);
  }

  public setTotalLaps(laps: number): void {
    this.totalLaps = clampLaps(laps);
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
    this.circuit.dispose();
    const activeWaypoints = this.trackMode === 'custom' ? this.customWaypoints : TRACK_WAYPOINTS;
    this.circuit = buildCircuitScene(
      this.scene,
      this.maxAniso,
      activeWaypoints,
      this.trackMode === 'custom',
      this.team
    );
    this.refreshSplineLookup();
    this.pitCrew.root.position.set(this.circuit.meta.pitBoxX, 0, this.circuit.meta.pitBoxZ);
    this.pitCrew.root.rotation.y = this.circuit.meta.pitBoxAngle;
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

  private persistSettings(): void {
    try {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({
          difficulty: this.difficulty,
          totalLaps: this.totalLaps,
          trackMode: this.trackMode,
        })
      );
    } catch {
      // Ignore storage access errors
    }
  }

  public toggleDrs(): void {
    if (this.phase !== 'racing' || this.inPit) return;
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
    this.pitTimer = 0;
    this.pitHint = false;
    this.lap = 1;
    this.sectorPassed = false;
    this.warnedTyres = false;
    this.offTrack = false;
    this.crashRadioCooldown = 0;
    this.lightTimer = 0;
    this.lightsLit = 0;
    this.lapStartMs = 0;
    this.totalRaceMs = 0;
    this.playerFinished = false;
    this.nextFinishOrder = 1;
    this.playerFinishOrder = 99;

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
      r.rig.root.position.set(r.x, 0, r.z);
      r.rig.root.rotation.y = r.angle;
    });

    this.playerRig.root.position.set(this.px, 0, this.pz);
    this.playerRig.root.rotation.y = this.pAngle;
    this.updateStartGantryVisuals();
    _currentLook.set(m.startLineX, 1.4, m.startLineZ);
  }

  private triggerRadio(msg: string, accent: HudSnapshot['radioAccent'], chirp = true): void {
    this.radioMsg = msg;
    this.radioAccent = accent;
    if (chirp) {
      this.audio.playRadioChirp();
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
    const stats = getCombinedCarStats(this.equippedCarId, this.equippedEngineId);

    if (this.phase === 'ready') {
      this.showcaseTime += dt;
      this.updateStartGantryVisuals();
      this.pitCrew.update(dt, 'idle', this.showcaseTime);
      this.audio.updateEngine(0, false, false, false, false, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
      return;
    }

    if (this.phase === 'garage') {
      this.showcaseTime += dt;
      this.playerRig.root.position.set(this.circuit.meta.pitBoxX, 0, this.circuit.meta.pitBoxZ);
      this.playerRig.root.rotation.y = this.circuit.meta.pitBoxAngle;
      this.pitCrew.update(dt, 'ready', this.showcaseTime);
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
      this.audio.updateEngine(0.18, true, false, false, true);
      return;
    }

    const dtMs = dt * 1000;
    if (this.phase === 'racing') {
      this.totalRaceMs += dtMs;
    }

    // Player controls
    const throttle =
      this.phase === 'racing' &&
      (this.keys.has('w') || this.keys.has('arrowup') || this.touchControls.throttle);
    const brake =
      this.phase === 'racing' &&
      (this.keys.has('s') || this.keys.has('arrowdown') || this.touchControls.brake);
    const handbrake =
      this.phase === 'racing' && (this.keys.has(' ') || this.touchControls.handbrake);
    const steerInput =
      this.phase === 'racing'
        ? (this.keys.has('d') || this.keys.has('arrowright') || this.touchControls.right ? 1 : 0) -
          (this.keys.has('a') || this.keys.has('arrowleft') || this.touchControls.left ? 1 : 0)
        : 0;
    this.handbrakeActive = handbrake && !this.inPit && Math.abs(this.pSpeed) > 1.2;

    // Dynamic Pit Box check using circuit.meta
    const m = this.circuit.meta;
    const distPit = Math.hypot(this.px - m.pitBoxX, this.pz - m.pitBoxZ);
    this.pitHint = distPit < 26 && this.tyreWear < 90 && !this.inPit && this.phase === 'racing';

    if (
      this.phase === 'racing' &&
      distPit < PIT_TRIGGER_RADIUS &&
      Math.abs(this.pSpeed) < PIT_MAX_ENTRY_SPEED &&
      !this.inPit &&
      this.tyreWear < 92
    ) {
      this.inPit = true;
      this.pitTimer = diffCfg.pitDuration;
      this.pSpeed = 0;
      this.drsActive = false;
      this.triggerRadio('Box, box! Pit crew servicing car...', 'gold', true);
      this.audio.playPitGun();
    }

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
        this.tyreWear = 100;
        this.warnedTyres = false;
        this.triggerRadio('Green light! Tyres fitted — go, go, go!', 'green', true);
        this.audio.playLightsOut();
      }
      this.audio.updateEngine(0, false, false, true, true, stats.engine.pitchMult, stats.engine.filterBoost, stats.engine.wave);
      this.audio.updateSkid(false, 0);
    } else if (this.phase === 'racing') {
      this.pitCrewActive = this.tyreWear < 40;
      this.pitCrew.update(dt, this.tyreWear < 40 ? 'ready' : 'idle', this.showcaseTime);
      this.circuit.pitBeaconMat.emissiveIntensity = this.tyreWear < 35 ? 1.4 : 0.65;

      // Nearest track surface check + local-frame pit lane exemption
      const nearest = this.findNearestSpline(this.px, this.pz);
      const startLocal = this.worldToStartLocal(this.px, this.pz);
      const inPitLaneApron =
        startLocal.x > -25 && startLocal.x < -10 && startLocal.z > -34 && startLocal.z < 76;
      this.offTrack = nearest.dist > ROAD_HALF_WIDTH + 2.2 && !inPitLaneApron;

      const grip = this.tyreWear < 30 ? diffCfg.gripPenalty : 1.0;
      const grassMul = this.offTrack ? 0.56 : 1.0;
      const topSpd =
        (stats.topSpeed + (this.drsActive ? stats.drsBonus : 0)) * grip * grassMul;

      if (handbrake) {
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
      if (Math.abs(this.pSpeed) > 0.8) {
        const dirSign = this.pSpeed > 0 ? 1 : -1;
        const hbTurnBoost = handbrake ? 1.72 : 1.0;
        this.pAngle -=
          steerInput * stats.handling * hbTurnBoost * dt * dirSign * (grip < 1 ? 0.86 : 1);
      }

      this.px += Math.sin(this.pAngle) * this.pSpeed * dt;
      this.pz += Math.cos(this.pAngle) * this.pSpeed * dt;

      // Dynamic world boundary around active track bounds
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

      // Spline progress & lap tracking
      this.pLastSplineT = this.pSplineT;
      this.pSplineT = nearest.t;

      // Tyre wear scaled by difficulty, car grip, and handbrake skidding
      if (Math.abs(this.pSpeed) > 5.0) {
        const skidWear = handbrake && Math.abs(this.pSpeed) > 10 ? 1.9 : 0;
        this.tyreWear = Math.max(
          0,
          this.tyreWear - dt * (diffCfg.tyreWearRate * stats.tyreWearMult + skidWear)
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

        if (this.lap >= this.totalLaps) {
          this.playerFinished = true;
          this.playerFinishOrder = this.nextFinishOrder++;
          this.phase = 'finished';
          this.drsActive = false;
          this.handbrakeActive = false;
          const pos = this.getPlayerPosition();
          const payout = calculateRacePayout(pos, this.difficulty, this.totalLaps, this.cash);
          this.cash = payout.newBalance;
          this.lastPayout = payout;
          this.persistEconomy();
          this.triggerRadio(
            `Checkered flag! P${pos} — earned ${formatMoney(payout.totalEarned)}!`,
            'cyan',
            false
          );
          this.audio.playFinishFanfare();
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
      // Gentle coast down after checkered flag
      this.handbrakeActive = false;
      this.pSpeed *= Math.max(0, 1 - dt * 1.4);
      this.px += Math.sin(this.pAngle) * this.pSpeed * dt;
      this.pz += Math.cos(this.pAngle) * this.pSpeed * dt;
      this.audio.updateEngine(
        Math.abs(this.pSpeed) / Math.max(40, stats.topSpeed),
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

    // Update AI Rivals along the smooth closed spline (paced by difficulty)
    const curveLen = this.circuit.curve.getLength();
    for (const r of this.rivals) {
      const pacedBase = r.baseSpeed * diffCfg.aiSpeedMultiplier;
      const targetSpeed = this.phase === 'finished' ? pacedBase * 0.45 : pacedBase;
      r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, 2.2, dt);

      const prevT = r.t;
      r.t = (r.t + (r.speed * dt) / curveLen) % 1;

      if (r.t > 0.42 && r.t < 0.78) {
        r.sectorPassed = true;
      }
      if (r.sectorPassed && prevT > 0.85 && r.t < 0.15 && !r.finished && this.phase === 'racing') {
        r.sectorPassed = false;
        if (r.lap >= this.totalLaps) {
          r.finished = true;
          r.finishOrder = this.nextFinishOrder++;
        } else {
          r.lap += 1;
        }
      }

      const pt = this.circuit.curve.getPointAt(r.t);
      const tangent = this.circuit.curve.getTangentAt(r.t).normalize();
      // Right normal for lane offset
      const nx = -tangent.z;
      const nz = tangent.x;
      const tx = pt.x + nx * r.laneOffset;
      const tz = pt.z + nz * r.laneOffset;

      const targetAng = Math.atan2(tangent.x, tangent.z);
      const diff = wrapAngle(targetAng - r.angle);
      r.angle += diff * Math.min(1, dt * 6.5);
      r.x = THREE.MathUtils.damp(r.x, tx, 5, dt);
      r.z = THREE.MathUtils.damp(r.z, tz, 5, dt);

      // Gentle car-to-car separation with player
      const dx = this.px - r.x;
      const dz = this.pz - r.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01 && dist < 3.4 && this.phase === 'racing' && !this.inPit) {
        const push = (3.4 - dist) * 0.5;
        const ux = dx / dist;
        const uz = dz / dist;
        this.px += ux * push;
        this.pz += uz * push;
        this.pSpeed *= 0.94;
        if (this.crashRadioCooldown <= 0) {
          this.crashRadioCooldown = 3.2;
          this.triggerRadio('Please be careful!', 'red', true);
          this.audio.beep(95, 110, 'triangle', 0.08);
        }
      }

      r.rig.root.position.set(r.x, 0, r.z);
      r.rig.root.rotation.y = r.angle;
      const wheelSpin = r.speed * dt * 2.1;
      for (const w of r.rig.wheels) {
        w.rotation.x += wheelSpin;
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

    if (this.phase === 'ready') {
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

    if (this.phase === 'garage') {
      // Pit-box showcase framing car, crew & custom team fascia sign on ANY track
      const sway = Math.sin(this.showcaseTime * 0.35) * 2.2;
      const camWorld = this.startLocalToWorld(-18 + 8.8, 20 + 6.4 + sway);
      const lookWorld = this.startLocalToWorld(-18 - 1.5, 20 - 0.5);
      _camDesired.set(camWorld.x, 3.3, camWorld.z);
      _lookDesired.set(lookWorld.x, 1.45, lookWorld.z);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
      _currentLook.lerp(_lookDesired, 1 - Math.exp(-6 * dt));
      this.camera.lookAt(_currentLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'tcam') {
      // Cockpit overhead T-cam perspective
      _camDesired.set(this.px - sinA * 0.45, 1.52, this.pz - cosA * 0.45);
      _lookDesired.set(this.px + sinA * 28, 1.05, this.pz + cosA * 28);
      this.camera.position.copy(_camDesired);
      _currentLook.copy(_lookDesired);
      this.camera.lookAt(_currentLook);
      const stats = getCombinedCarStats(this.equippedCarId, this.equippedEngineId);
      const targetFov = 68 + (Math.abs(this.pSpeed) / Math.max(45, stats.topSpeed)) * 14 + (this.drsActive ? 5 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Smooth third-person chase camera with speed FOV widening
    const camDist = 11.4 + (this.drsActive ? 0.9 : 0);
    const camHeight = 4.35;
    _camDesired.set(this.px - sinA * camDist, camHeight, this.pz - cosA * camDist);
    _lookDesired.set(this.px + sinA * 10.5, 1.35, this.pz + cosA * 10.5);

    const dampFactor = 1 - Math.exp(-8.5 * dt);
    this.camera.position.lerp(_camDesired, dampFactor);
    _currentLook.lerp(_lookDesired, 1 - Math.exp(-10 * dt));
    this.camera.lookAt(_currentLook);

    const stats = getCombinedCarStats(this.equippedCarId, this.equippedEngineId);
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

  private getPlayerPosition(): number {
    const found = this.getStandings().find((s) => s.isPlayer);
    return found ? found.position : 1;
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 65) return;
    this.lastHudEmit = now;

    const stats = getCombinedCarStats(this.equippedCarId, this.equippedEngineId);
    const absSpeed = Math.abs(this.pSpeed);
    const speedKmh = Math.round(absSpeed * PLAYER_CONFIG.speedToKmh);
    const maxKmh = Math.round((stats.topSpeed + stats.drsBonus) * PLAYER_CONFIG.speedToKmh);
    const gear = this.pSpeed < -1 ? -1 : Math.max(1, Math.min(8, Math.ceil((speedKmh / Math.max(120, maxKmh * 0.92)) * 8)));
    const rpmRatio = Math.min(1, ((speedKmh % 48) / 48) * 0.72 + (absSpeed / Math.max(45, stats.topSpeed)) * 0.35);

    const standings = this.getStandings();
    const playerStanding = standings.find((s) => s.isPlayer)?.position ?? 1;

    this.onHudUpdate({
      phase: this.phase,
      speedKmh,
      gear,
      rpmRatio,
      lap: this.lap,
      totalLaps: this.totalLaps,
      difficulty: this.difficulty,
      trackMode: this.trackMode,
      team: { ...this.team },
      position: playerStanding,
      totalCars: this.rivals.length + 1,
      tyreWear: Math.round(this.tyreWear),
      drsAvailable: this.drsAvailable,
      drsActive: this.drsActive,
      handbrakeActive: this.handbrakeActive,
      inPit: this.inPit,
      pitTimer: Math.max(0, this.pitTimer),
      pitHint: this.pitHint,
      pitCrewActive: this.pitCrewActive,
      lightsLit: this.lightsLit,
      radioMsg: this.radioMsg,
      radioAccent: this.radioAccent,
      lapTimeMs: this.phase === 'racing' ? now - this.lapStartMs : 0,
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
      lastPayout: this.lastPayout,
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
    this.rivals.forEach((r) => r.rig.dispose());
    this.circuit.dispose();
    this.circuitEnv.dispose();
    this.shadowTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
