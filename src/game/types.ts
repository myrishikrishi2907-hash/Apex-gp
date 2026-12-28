export type CameraMode = 'chase' | 'tcam';

export type GamePhase = 'ready' | 'garage' | 'lights' | 'racing' | 'finished';

export type TrackMode = 'normal' | 'custom';

export type Difficulty = 'rookie' | 'pro' | 'legend';

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  description: string;
  aiSpeedMultiplier: number;
  tyreWearRate: number;
  pitDuration: number;
  gripPenalty: number;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  rookie: {
    id: 'rookie',
    label: 'Rookie',
    description: 'Relaxed AI pace, lower tyre wear, faster pit stops',
    aiSpeedMultiplier: 0.84,
    tyreWearRate: 1.05,
    pitDuration: 1.9,
    gripPenalty: 0.78,
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    description: 'Balanced pack racing, realistic wear & pit timing',
    aiSpeedMultiplier: 1.0,
    tyreWearRate: 1.6,
    pitDuration: 2.4,
    gripPenalty: 0.65,
  },
  legend: {
    id: 'legend',
    label: 'Legend',
    description: 'Aggressive AI pace, rapid tyre drop, tough pit window',
    aiSpeedMultiplier: 1.16,
    tyreWearRate: 2.15,
    pitDuration: 2.9,
    gripPenalty: 0.56,
  },
};

export interface TeamConfig {
  name: string;
  number: string;
  primaryColor: string;
  accentColor: string;
}

export const DEFAULT_TEAM_CONFIG: TeamConfig = {
  name: 'Scuderia Apex',
  number: '16',
  primaryColor: '#E10600',
  accentColor: '#FFFFFF',
};

export const LIVERY_PRESETS = [
  { label: 'Rosso', color: '#E10600' },
  { label: 'Cobalt', color: '#1D4ED8' },
  { label: 'Papaya', color: '#F97316' },
  { label: 'Emerald', color: '#059669' },
  { label: 'Obsidian', color: '#1E293B' },
  { label: 'Gold', color: '#CA8A04' },
  { label: 'Teal', color: '#0D9488' },
  { label: 'Crimson', color: '#9F1239' },
] as const;

export const ACCENT_PRESETS = [
  { label: 'White', color: '#F8FAFC' },
  { label: 'Yellow', color: '#FACC15' },
  { label: 'Cyan', color: '#22D3EE' },
  { label: 'Red', color: '#EF4444' },
  { label: 'Slate', color: '#0F172A' },
  { label: 'Silver', color: '#CBD5E1' },
] as const;

export const MIN_LAPS = 1;
export const MAX_LAPS = 10;
export const DEFAULT_LAPS = 3;

export function clampLaps(laps: number): number {
  return Math.max(MIN_LAPS, Math.min(MAX_LAPS, Math.round(laps)));
}

export interface MinimapCar {
  id: string;
  x: number;
  z: number;
  angle: number;
  color: string;
  isPlayer: boolean;
}

export interface RaceResultEntry {
  name: string;
  color: string;
  isPlayer: boolean;
  position: number;
  finished: boolean;
}

export const STARTING_CASH = 20000;

export interface CarSpec {
  id: string;
  tier: number;
  name: string;
  classLabel: string;
  price: number;
  defaultPrimary: string;
  defaultAccent: string;
  topSpeed: number; // world units/sec
  accelRate: number; // lerp factor
  handling: number; // turn rate rad/sec
  drsBonus: number;
  tyreWearMult: number; // lower = better tyre life
  brakeRate: number;
  stats: {
    speed: number;
    accel: number;
    handling: number;
    grip: number;
  };
}

interface CarSeed {
  id: string;
  tier: number;
  name: string;
  classLabel: string;
  price: number;
  primary: string;
  accent: string;
}

const CAR_SEEDS: CarSeed[] = [
  { id: 'car-1', tier: 1, name: 'Veloce Rookie', classLabel: 'Academy', price: 0, primary: '#E10600', accent: '#FFFFFF' },
  { id: 'car-2', tier: 2, name: 'Sprint Cadet', classLabel: 'Academy', price: 12000, primary: '#2563EB', accent: '#F8FAFC' },
  { id: 'car-3', tier: 3, name: 'Strada Club', classLabel: 'Club Cup', price: 24000, primary: '#EA580C', accent: '#0F172A' },
  { id: 'car-4', tier: 4, name: 'Tarmac Junior', classLabel: 'Formula 3', price: 38000, primary: '#0D9488', accent: '#F8FAFC' },
  { id: 'car-5', tier: 5, name: 'Kargo Spec', classLabel: 'Formula 3', price: 52000, primary: '#64748B', accent: '#FACC15' },
  { id: 'car-6', tier: 6, name: 'Nova Feather', classLabel: 'Formula 3', price: 68000, primary: '#0891B2', accent: '#0F172A' },
  { id: 'car-7', tier: 7, name: 'Corsa Sprint', classLabel: 'Formula 2', price: 86000, primary: '#F97316', accent: '#FFFFFF' },
  { id: 'car-8', tier: 8, name: 'Vector F2', classLabel: 'Formula 2', price: 105000, primary: '#4F46E5', accent: '#E2E8F0' },
  { id: 'car-9', tier: 9, name: 'Pista Aero', classLabel: 'Formula 2', price: 126000, primary: '#16A34A', accent: '#0F172A' },
  { id: 'car-10', tier: 10, name: 'Vortex RS', classLabel: 'Midfield', price: 148000, primary: '#059669', accent: '#FACC15' },
  { id: 'car-11', tier: 11, name: 'Cinder GT', classLabel: 'Midfield', price: 172000, primary: '#DC2626', accent: '#0F172A' },
  { id: 'car-12', tier: 12, name: 'Alpine Pulse', classLabel: 'Midfield', price: 198000, primary: '#0284C7', accent: '#F472B6' },
  { id: 'car-13', tier: 13, name: 'Borealis GT', classLabel: 'Works GT', price: 226000, primary: '#0F766E', accent: '#CBD5E1' },
  { id: 'car-14', tier: 14, name: 'Raptor Works', classLabel: 'Works GT', price: 256000, primary: '#334155', accent: '#38BDF8' },
  { id: 'car-15', tier: 15, name: 'Solaris V8', classLabel: 'Works GT', price: 288000, primary: '#D97706', accent: '#0F172A' },
  { id: 'car-16', tier: 16, name: 'Kestrel Evo', classLabel: 'Pro Spec', price: 322000, primary: '#1E293B', accent: '#22D3EE' },
  { id: 'car-17', tier: 17, name: 'Zonda Track', classLabel: 'Pro Spec', price: 358000, primary: '#7C3AED', accent: '#F8FAFC' },
  { id: 'car-18', tier: 18, name: 'Monza Silver', classLabel: 'Pro Spec', price: 396000, primary: '#94A3B8', accent: '#EF4444' },
  { id: 'car-19', tier: 19, name: 'Tempest V10', classLabel: 'Grand Prix', price: 436000, primary: '#9F1239', accent: '#FACC15' },
  { id: 'car-20', tier: 20, name: 'Valkyrie GP', classLabel: 'Grand Prix', price: 478000, primary: '#047857', accent: '#A7F3D0' },
  { id: 'car-21', tier: 21, name: 'Comet Spec-R', classLabel: 'Grand Prix', price: 522000, primary: '#1D4ED8', accent: '#FACC15' },
  { id: 'car-22', tier: 22, name: 'Mirage Works', classLabel: 'Factory Evo', price: 568000, primary: '#2563EB', accent: '#22D3EE' },
  { id: 'car-23', tier: 23, name: 'Phantom Carbon', classLabel: 'Factory Evo', price: 616000, primary: '#111827', accent: '#F97316' },
  { id: 'car-24', tier: 24, name: 'Aurora RSX', classLabel: 'Factory Evo', price: 666000, primary: '#0E7490', accent: '#FDE047' },
  { id: 'car-25', tier: 25, name: 'Obsidian Proto', classLabel: 'Proto-X', price: 718000, primary: '#0F172A', accent: '#EF4444' },
  { id: 'car-26', tier: 26, name: 'Nemesis Zero', classLabel: 'Proto-X', price: 772000, primary: '#881337', accent: '#F8FAFC' },
  { id: 'car-27', tier: 27, name: 'Titanium One', classLabel: 'Proto-X', price: 828000, primary: '#475569', accent: '#10B981' },
  { id: 'car-28', tier: 28, name: 'Hyperion Apex', classLabel: 'Ultimate', price: 886000, primary: '#CA8A04', accent: '#0F172A' },
  { id: 'car-29', tier: 29, name: 'Eclipse V12', classLabel: 'Ultimate', price: 946000, primary: '#020617', accent: '#22D3EE' },
  { id: 'car-30', tier: 30, name: 'Apex Sovereign X', classLabel: 'Legend', price: 1020000, primary: '#EAB308', accent: '#991B1B' },
];

export const CAR_CATALOG: CarSpec[] = CAR_SEEDS.map((seed, idx) => {
  const p = idx / (CAR_SEEDS.length - 1); // 0..1 progression
  const wobble = (idx % 3 === 1 ? 1 : idx % 3 === 2 ? -1 : 0);
  const speedRating = Math.min(100, Math.round(38 + p * 62 + (wobble > 0 ? 1 : 0)));
  const accelRating = Math.min(100, Math.round(36 + p * 64 + (wobble < 0 ? 1 : 0)));
  const handlingRating = Math.min(100, Math.round(42 + p * 58 + (wobble === 0 ? 1 : 0)));
  const gripRating = Math.min(100, Math.round(40 + p * 60));

  return {
    id: seed.id,
    tier: seed.tier,
    name: seed.name,
    classLabel: seed.classLabel,
    price: seed.price,
    defaultPrimary: seed.primary,
    defaultAccent: seed.accent,
    topSpeed: Number((62 + p * 44).toFixed(1)),
    accelRate: Number((1.3 + p * 1.28).toFixed(2)),
    handling: Number((1.54 + p * 0.76).toFixed(2)),
    drsBonus: Math.round(14 + p * 18),
    tyreWearMult: Number((1.08 - p * 0.5).toFixed(2)),
    brakeRate: Number((2.85 + p * 2.05).toFixed(2)),
    stats: {
      speed: speedRating,
      accel: accelRating,
      handling: handlingRating,
      grip: gripRating,
    },
  };
});

export interface EngineSpec {
  id: string;
  name: string;
  note: string;
  price: number;
  speedBonus: number;
  accelMult: number;
  drsBonusAdd: number;
  pitchMult: number;
  filterBoost: number;
  wave: 'sawtooth' | 'triangle' | 'square';
}

export const ENGINE_CATALOG: EngineSpec[] = [
  {
    id: 'eng-1',
    name: 'Inline-4 Stock',
    note: 'Smooth factory note',
    price: 0,
    speedBonus: 0,
    accelMult: 1.0,
    drsBonusAdd: 0,
    pitchMult: 0.94,
    filterBoost: 0,
    wave: 'sawtooth',
  },
  {
    id: 'eng-2',
    name: 'Turbo V6 Sport',
    note: 'Punchy boost spool',
    price: 15000,
    speedBonus: 4,
    accelMult: 1.12,
    drsBonusAdd: 1,
    pitchMult: 1.06,
    filterBoost: 180,
    wave: 'sawtooth',
  },
  {
    id: 'eng-3',
    name: 'Hybrid V6 Pro',
    note: 'Electric torque surge',
    price: 40000,
    speedBonus: 8,
    accelMult: 1.22,
    drsBonusAdd: 3,
    pitchMult: 1.18,
    filterBoost: 360,
    wave: 'sawtooth',
  },
  {
    id: 'eng-4',
    name: 'Screamer V8',
    note: 'High-rev GP bark',
    price: 85000,
    speedBonus: 12,
    accelMult: 1.32,
    drsBonusAdd: 4,
    pitchMult: 1.34,
    filterBoost: 560,
    wave: 'sawtooth',
  },
  {
    id: 'eng-5',
    name: 'Atmos V10 GP',
    note: 'Soaring classic scream',
    price: 150000,
    speedBonus: 17,
    accelMult: 1.44,
    drsBonusAdd: 6,
    pitchMult: 1.52,
    filterBoost: 780,
    wave: 'sawtooth',
  },
  {
    id: 'eng-6',
    name: 'Quantum V12X',
    note: 'Ferocious hypercar roar',
    price: 260000,
    speedBonus: 23,
    accelMult: 1.58,
    drsBonusAdd: 9,
    pitchMult: 1.68,
    filterBoost: 1050,
    wave: 'square',
  },
];

export interface CombinedCarStats {
  car: CarSpec;
  engine: EngineSpec;
  topSpeed: number;
  accelRate: number;
  handling: number;
  drsBonus: number;
  tyreWearMult: number;
  brakeRate: number;
}

export function getCarById(id: string): CarSpec {
  return CAR_CATALOG.find((c) => c.id === id) ?? CAR_CATALOG[0];
}

export function getEngineById(id: string): EngineSpec {
  return ENGINE_CATALOG.find((e) => e.id === id) ?? ENGINE_CATALOG[0];
}

export function getCombinedCarStats(carId: string, engineId: string): CombinedCarStats {
  const car = getCarById(carId);
  const engine = getEngineById(engineId);
  return {
    car,
    engine,
    topSpeed: car.topSpeed + engine.speedBonus,
    accelRate: car.accelRate * engine.accelMult,
    handling: car.handling,
    drsBonus: car.drsBonus + engine.drsBonusAdd,
    tyreWearMult: car.tyreWearMult,
    brakeRate: car.brakeRate,
  };
}

export interface RacePayoutBreakdown {
  position: number;
  baseReward: number;
  winBonus: number;
  difficultyLabel: string;
  difficultyMult: number;
  lapBonus: number;
  totalEarned: number;
  newBalance: number;
}

export function calculateRacePayout(
  position: number,
  difficulty: Difficulty,
  totalLaps: number,
  currentCash: number
): RacePayoutBreakdown {
  const posTable = [35000, 26000, 20000, 16000, 13000, 10500, 8500, 7000, 5800, 4800, 4000];
  const baseReward = posTable[Math.min(posTable.length - 1, Math.max(0, position - 1))];
  const winBonus = position === 1 ? 15000 : position === 2 ? 5000 : position === 3 ? 2000 : 0;
  const diffMult = difficulty === 'legend' ? 1.85 : difficulty === 'pro' ? 1.35 : 1.0;
  const lapBonus = Math.max(0, totalLaps - 1) * (position === 1 ? 5500 : 2800);
  const raw = (baseReward + winBonus + lapBonus) * diffMult;
  const totalEarned = Math.round(raw / 500) * 500;
  return {
    position,
    baseReward,
    winBonus,
    difficultyLabel: DIFFICULTY_CONFIGS[difficulty].label,
    difficultyMult: diffMult,
    lapBonus,
    totalEarned,
    newBalance: currentCash + totalEarned,
  };
}

export function formatMoney(amount: number): string {
  return `$${Math.max(0, Math.round(amount)).toLocaleString('en-US')}`;
}

export interface HudSnapshot {
  phase: GamePhase;
  speedKmh: number;
  gear: number;
  rpmRatio: number;
  lap: number;
  totalLaps: number;
  difficulty: Difficulty;
  trackMode: TrackMode;
  team: TeamConfig;
  position: number;
  totalCars: number;
  tyreWear: number;
  drsAvailable: boolean;
  drsActive: boolean;
  handbrakeActive: boolean;
  inPit: boolean;
  pitTimer: number;
  pitHint: boolean;
  pitCrewActive: boolean;
  lightsLit: number;
  radioMsg: string;
  radioAccent: 'gold' | 'green' | 'red' | 'cyan';
  lapTimeMs: number;
  bestLapMs: number | null;
  totalRaceMs: number;
  cameraMode: CameraMode;
  muted: boolean;
  minimapCars: MinimapCar[];
  results: RaceResultEntry[];
  offTrack: boolean;
  cash: number;
  ownedCarIds: string[];
  ownedEngineIds: string[];
  equippedCarId: string;
  equippedEngineId: string;
  lastPayout: RacePayoutBreakdown | null;
}

export interface TrackWaypoint {
  x: number;
  z: number;
}

// Preserves the exact waypoint layout from the original script
export const TRACK_WAYPOINTS: TrackWaypoint[] = [
  { x: 0, z: 0 },
  { x: 0, z: 140 },
  { x: 60, z: 220 },
  { x: 180, z: 220 },
  { x: 240, z: 140 },
  { x: 240, z: -60 },
  { x: 180, z: -140 },
  { x: 60, z: -140 },
  { x: 0, z: -60 },
];

export const CUSTOM_TRACK_PRESETS: { id: string; label: string; points: TrackWaypoint[] }[] = [
  {
    id: 'hairpin',
    label: 'Hairpin GP',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: 150 },
      { x: 75, z: 230 },
      { x: 195, z: 210 },
      { x: 225, z: 110 },
      { x: 135, z: 65 },
      { x: 235, z: -30 },
      { x: 190, z: -135 },
      { x: 65, z: -130 },
      { x: 0, z: -60 },
    ],
  },
  {
    id: 'oval',
    label: 'Speed Oval',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: 165 },
      { x: 85, z: 245 },
      { x: 195, z: 165 },
      { x: 195, z: -35 },
      { x: 85, z: -115 },
      { x: 0, z: -40 },
    ],
  },
  {
    id: 'sweep',
    label: 'Fast Sweep',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: 160 },
      { x: 95, z: 250 },
      { x: 235, z: 235 },
      { x: 280, z: 100 },
      { x: 230, z: -100 },
      { x: 95, z: -155 },
      { x: 0, z: -75 },
    ],
  },
  {
    id: 'chicane',
    label: 'Chicane Ring',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: 145 },
      { x: 80, z: 215 },
      { x: 135, z: 160 },
      { x: 215, z: 215 },
      { x: 265, z: 110 },
      { x: 250, z: -65 },
      { x: 170, z: -135 },
      { x: 90, z: -75 },
      { x: 0, z: -90 },
    ],
  },
];

export const DEFAULT_CUSTOM_WAYPOINTS: TrackWaypoint[] = CUSTOM_TRACK_PRESETS[0].points;

export const MIN_CUSTOM_WAYPOINTS = 4;
export const MAX_CUSTOM_WAYPOINTS = 24;

export interface TrackMeta {
  isCustom: boolean;
  startX: number;
  startZ: number;
  startAngle: number;
  startT: number;
  startLineX: number;
  startLineZ: number;
  pitBoxX: number;
  pitBoxZ: number;
  pitBoxAngle: number;
  pitBoxT: number;
  drsStartT: number;
  drsEndT: number;
  drsLineX: number;
  drsLineZ: number;
  drsLineAngle: number;
  lengthMeters: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export const ROAD_HALF_WIDTH = 11.0;
export const KERB_HALF_WIDTH = 12.6;
export const TOTAL_LAPS = DEFAULT_LAPS;

export const PIT_BOX_POS = { x: -18.0, z: 20.0 };
export const PIT_TRIGGER_RADIUS = 7.5;
export const PIT_MAX_ENTRY_SPEED = 20.0;
export const PIT_DURATION = 2.4;

export const DRS_ZONE = {
  minX: 210.0,
  minZ: -35.0,
  maxZ: 160.0,
  lineZ: 91.5,
};

export const RIVAL_CONFIGS = [
  { id: 'rival-1', name: 'Blue Bull #1', x: -4.5, z: -9.5, speed: 60.5, color: '#005AFF', accent: '#FFD700', number: '1' },
  { id: 'rival-2', name: 'Papaya #4', x: 4.5, z: -17.0, speed: 58.0, color: '#FF8000', accent: '#111827', number: '4' },
  { id: 'rival-3', name: 'Silver Arrow #63', x: -4.5, z: -24.5, speed: 55.6, color: '#00D2BE', accent: '#0F172A', number: '63' },
  { id: 'rival-4', name: 'Emerald #14', x: 4.5, z: -32.0, speed: 53.2, color: '#059669', accent: '#E2E8F0', number: '14' },
  { id: 'rival-5', name: 'Crimson #55', x: -4.5, z: -39.5, speed: 51.0, color: '#BE123C', accent: '#FACC15', number: '55' },
  { id: 'rival-6', name: 'Cobalt #10', x: 4.5, z: -47.0, speed: 49.0, color: '#0284C7', accent: '#F472B6', number: '10' },
  { id: 'rival-7', name: 'Violet #23', x: -4.5, z: -54.5, speed: 47.0, color: '#7C3AED', accent: '#F8FAFC', number: '23' },
  { id: 'rival-8', name: 'Amber #27', x: 4.5, z: -62.0, speed: 45.2, color: '#D97706', accent: '#0F172A', number: '27' },
  { id: 'rival-9', name: 'Slate #22', x: -4.5, z: -69.5, speed: 43.4, color: '#475569', accent: '#38BDF8', number: '22' },
  { id: 'rival-10', name: 'Coral #77', x: 4.5, z: -77.0, speed: 41.5, color: '#E11D48', accent: '#FFFFFF', number: '77' },
] as const;

export const PLAYER_CONFIG = {
  name: DEFAULT_TEAM_CONFIG.name,
  color: DEFAULT_TEAM_CONFIG.primaryColor,
  accent: DEFAULT_TEAM_CONFIG.accentColor,
  number: DEFAULT_TEAM_CONFIG.number,
  maxSpeed: 68.0,
  drsBonus: 16.0,
  speedToKmh: 4.55,
};
