export type CameraMode = 'chase' | 'tcam';

export type GamePhase =
  | 'ready'
  | 'garage'
  | 'qualifying'
  | 'quali_results'
  | 'lights'
  | 'racing'
  | 'pitstop'
  | 'finished';

export type TrackMode = 'normal' | 'custom';

export type Difficulty = 'rookie' | 'pro' | 'legend' | 'max_playing' | 'mad_max';

export type PodiumSequence = 'none' | 'driver_exit' | 'podium';
export type PodiumExitStage = 'climbing' | 'standing' | 'walking';

export type WeatherId = 'pleasant' | 'hot' | 'wet' | 'sunset' | 'fog' | 'night' | 'snow';

export interface WeatherConfig {
  id: WeatherId;
  label: string;
  tempLabel: string;
  description: string;
  gripMult: number;
  wetTyreBonus: number;
  tyreWearMult: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  skyGround: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
  hillColor: string;
  roadRoughness: number;
  roadMetalness: number;
  pitColor: string;
  wetSheen: boolean;
  particleType: 'none' | 'rain' | 'snow' | 'dust';
  swatch: string;
}

export const WEATHER_LIST: WeatherId[] = [
  'pleasant',
  'hot',
  'wet',
  'sunset',
  'fog',
  'night',
  'snow',
];

export const WEATHER_CONFIGS: Record<WeatherId, WeatherConfig> = {
  pleasant: {
    id: 'pleasant',
    label: 'Pleasant',
    tempLabel: '22°C',
    description: 'Clear sky, dry grip',
    gripMult: 1.0,
    wetTyreBonus: 0,
    tyreWearMult: 1.0,
    skyTop: '#1e4f8a',
    skyMid: '#4a89c7',
    skyHorizon: '#9ec5e6',
    skyGround: '#c8dce8',
    fogColor: '#b9d6ee',
    fogDensity: 0.00145,
    hemiSky: '#bfe0ff',
    hemiGround: '#315938',
    hemiIntensity: 0.92,
    keyColor: '#fff2d9',
    keyIntensity: 2.2,
    rimColor: '#b0d4ff',
    rimIntensity: 0.65,
    exposure: 1.08,
    hillColor: '#396f45',
    roadRoughness: 0.88,
    roadMetalness: 0.06,
    pitColor: '#434852',
    wetSheen: false,
    particleType: 'none',
    swatch: '#38bdf8',
  },
  hot: {
    id: 'hot',
    label: 'Hot',
    tempLabel: '41°C',
    description: 'Baked asphalt, faster wear',
    gripMult: 1.02,
    wetTyreBonus: -0.04,
    tyreWearMult: 1.32,
    skyTop: '#1f5c99',
    skyMid: '#68a4d4',
    skyHorizon: '#f2d39c',
    skyGround: '#e6c88e',
    fogColor: '#edd7ad',
    fogDensity: 0.00175,
    hemiSky: '#ffe7be',
    hemiGround: '#6b5e36',
    hemiIntensity: 0.98,
    keyColor: '#ffdda0',
    keyIntensity: 2.55,
    rimColor: '#ffd2a1',
    rimIntensity: 0.55,
    exposure: 1.14,
    hillColor: '#6f7342',
    roadRoughness: 0.94,
    roadMetalness: 0.04,
    pitColor: '#565049',
    wetSheen: false,
    particleType: 'dust',
    swatch: '#f59e0b',
  },
  wet: {
    id: 'wet',
    label: 'Wet',
    tempLabel: '14°C',
    description: 'Rain puddles, slick track',
    gripMult: 0.86,
    wetTyreBonus: 0.14,
    tyreWearMult: 0.84,
    skyTop: '#1e293b',
    skyMid: '#3f5066',
    skyHorizon: '#6f8196',
    skyGround: '#546476',
    fogColor: '#64748b',
    fogDensity: 0.00265,
    hemiSky: '#9fb4cb',
    hemiGround: '#24352f',
    hemiIntensity: 0.82,
    keyColor: '#d7e5f5',
    keyIntensity: 1.25,
    rimColor: '#94b8dc',
    rimIntensity: 0.72,
    exposure: 1.0,
    hillColor: '#284735',
    roadRoughness: 0.24,
    roadMetalness: 0.28,
    pitColor: '#272f3a',
    wetSheen: true,
    particleType: 'rain',
    swatch: '#0ea5e9',
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    tempLabel: '19°C',
    description: 'Golden dusk glow',
    gripMult: 0.98,
    wetTyreBonus: 0,
    tyreWearMult: 0.96,
    skyTop: '#24204c',
    skyMid: '#8a3e5e',
    skyHorizon: '#f28b50',
    skyGround: '#d46b4b',
    fogColor: '#cc7a5c',
    fogDensity: 0.0019,
    hemiSky: '#f59e7a',
    hemiGround: '#3d2f2b',
    hemiIntensity: 0.86,
    keyColor: '#ff9d5c',
    keyIntensity: 2.15,
    rimColor: '#9a7fd4',
    rimIntensity: 0.75,
    exposure: 1.06,
    hillColor: '#4c4637',
    roadRoughness: 0.78,
    roadMetalness: 0.1,
    pitColor: '#443d41',
    wetSheen: false,
    particleType: 'none',
    swatch: '#fb7185',
  },
  fog: {
    id: 'fog',
    label: 'Foggy',
    tempLabel: '11°C',
    description: 'Dense mist, cool tarmac',
    gripMult: 0.93,
    wetTyreBonus: 0.05,
    tyreWearMult: 0.9,
    skyTop: '#64748b',
    skyMid: '#94a3b8',
    skyHorizon: '#cbd5e1',
    skyGround: '#aebbc9',
    fogColor: '#bcc7d4',
    fogDensity: 0.0058,
    hemiSky: '#dce6f0',
    hemiGround: '#42524c',
    hemiIntensity: 0.95,
    keyColor: '#e2e8f0',
    keyIntensity: 1.05,
    rimColor: '#cbd5e1',
    rimIntensity: 0.6,
    exposure: 1.0,
    hillColor: '#566963',
    roadRoughness: 0.68,
    roadMetalness: 0.12,
    pitColor: '#555d66',
    wetSheen: false,
    particleType: 'none',
    swatch: '#94a3b8',
  },
  night: {
    id: 'night',
    label: 'Night',
    tempLabel: '16°C',
    description: 'Floodlit midnight GP',
    gripMult: 1.01,
    wetTyreBonus: 0,
    tyreWearMult: 0.9,
    skyTop: '#040814',
    skyMid: '#0c1830',
    skyHorizon: '#1c2f4f',
    skyGround: '#132036',
    fogColor: '#132038',
    fogDensity: 0.0021,
    hemiSky: '#7ea2d4',
    hemiGround: '#162426',
    hemiIntensity: 0.85,
    keyColor: '#d9ecff',
    keyIntensity: 1.75,
    rimColor: '#60a5fa',
    rimIntensity: 0.95,
    exposure: 1.12,
    hillColor: '#1a2c2b',
    roadRoughness: 0.42,
    roadMetalness: 0.18,
    pitColor: '#1e2430',
    wetSheen: true,
    particleType: 'none',
    swatch: '#6366f1',
  },
  snow: {
    id: 'snow',
    label: 'Snow',
    tempLabel: '-3°C',
    description: 'Frosted tarmac, icy grip',
    gripMult: 0.82,
    wetTyreBonus: 0.14,
    tyreWearMult: 0.8,
    skyTop: '#6e849e',
    skyMid: '#a9bccf',
    skyHorizon: '#e2ebf3',
    skyGround: '#d5e0ea',
    fogColor: '#dbe5ef',
    fogDensity: 0.00285,
    hemiSky: '#eef5fb',
    hemiGround: '#9fb4c7',
    hemiIntensity: 1.1,
    keyColor: '#f2f7ff',
    keyIntensity: 1.55,
    rimColor: '#bae6fd',
    rimIntensity: 0.72,
    exposure: 1.06,
    hillColor: '#b7c9d9',
    roadRoughness: 0.56,
    roadMetalness: 0.14,
    pitColor: '#6b7685',
    wetSheen: false,
    particleType: 'snow',
    swatch: '#e0f2fe',
  },
};

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  description: string;
  aiSpeedMultiplier: number;
  tyreWearRate: number;
  pitDuration: number;
  gripPenalty: number;
}

export const MAX_PLAYING_UNLOCK_COST = 40000;
export const MAD_MAX_UNLOCK_COST = 80000;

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
  max_playing: {
    id: 'max_playing',
    label: 'Max Playing',
    description: 'Brutal AI machines, shredding tyres, lightning rival pits · 2.6x cash',
    aiSpeedMultiplier: 1.56,
    tyreWearRate: 3.35,
    pitDuration: 4.1,
    gripPenalty: 0.44,
  },
  mad_max: {
    id: 'mad_max',
    label: 'Mad Max',
    description: 'Faster-than-you rivals constantly dive & overtake · 3.8x cash',
    aiSpeedMultiplier: 1.92,
    tyreWearRate: 4.35,
    pitDuration: 4.9,
    gripPenalty: 0.36,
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
export const MAX_LAPS_MAD_MAX = 25;
export const DEFAULT_LAPS = 3;

export function getMaxLapsForDifficulty(difficulty: Difficulty): number {
  return difficulty === 'mad_max' ? MAX_LAPS_MAD_MAX : MAX_LAPS;
}

export function clampLaps(laps: number, maxLaps = MAX_LAPS): number {
  return Math.max(MIN_LAPS, Math.min(maxLaps, Math.round(laps)));
}

export interface MinimapCar {
  id: string;
  x: number;
  z: number;
  angle: number;
  color: string;
  isPlayer: boolean;
  inPit?: boolean;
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
  madMaxCapable?: boolean;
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
    id: 'eng-7',
    name: 'Inline-4 Turbo',
    note: 'Crisp wastegate punch',
    price: 7500,
    speedBonus: 2,
    accelMult: 1.06,
    drsBonusAdd: 1,
    pitchMult: 1.0,
    filterBoost: 95,
    wave: 'triangle',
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
    id: 'eng-8',
    name: 'Flat-6 Boxer',
    note: 'Metallic corner howl',
    price: 26000,
    speedBonus: 6,
    accelMult: 1.17,
    drsBonusAdd: 2,
    pitchMult: 1.12,
    filterBoost: 270,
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
    id: 'eng-9',
    name: 'Twin-Rotor GP',
    note: 'High-spin rotary buzz',
    price: 60000,
    speedBonus: 10,
    accelMult: 1.27,
    drsBonusAdd: 3,
    pitchMult: 1.26,
    filterBoost: 470,
    wave: 'triangle',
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
    id: 'eng-10',
    name: 'Twin-Turbo V8 Evo',
    note: 'Deep track thunder',
    price: 115000,
    speedBonus: 15,
    accelMult: 1.38,
    drsBonusAdd: 5,
    pitchMult: 1.42,
    filterBoost: 670,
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
    id: 'eng-11',
    name: 'V10 Hybrid Works',
    note: 'Screaming hybrid thrust',
    price: 195000,
    speedBonus: 20,
    accelMult: 1.5,
    drsBonusAdd: 7,
    pitchMult: 1.6,
    filterBoost: 910,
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
  {
    id: 'eng-12',
    name: 'Quad-Turbo V12',
    note: 'Relentless top-end pull',
    price: 330000,
    speedBonus: 26,
    accelMult: 1.65,
    drsBonusAdd: 10,
    pitchMult: 1.76,
    filterBoost: 1180,
    wave: 'square',
  },
  {
    id: 'eng-13',
    name: 'Cryo W16 Proto',
    note: 'Massive turbine surge',
    price: 410000,
    speedBonus: 29,
    accelMult: 1.72,
    drsBonusAdd: 11,
    pitchMult: 1.84,
    filterBoost: 1320,
    wave: 'sawtooth',
  },
  {
    id: 'eng-14',
    name: 'Ion Flux Hybrid',
    note: 'Razor-sharp electric whine',
    price: 495000,
    speedBonus: 32,
    accelMult: 1.8,
    drsBonusAdd: 13,
    pitchMult: 1.94,
    filterBoost: 1460,
    wave: 'triangle',
  },
  {
    id: 'eng-15',
    name: 'Apex V16 Titanium',
    note: 'Shrill championship siren',
    price: 585000,
    speedBonus: 35,
    accelMult: 1.88,
    drsBonusAdd: 14,
    pitchMult: 2.04,
    filterBoost: 1620,
    wave: 'square',
  },
  {
    id: 'eng-16',
    name: 'Sovereign Omega X',
    note: 'Ultimate prototype power unit',
    price: 690000,
    speedBonus: 39,
    accelMult: 1.96,
    drsBonusAdd: 16,
    pitchMult: 2.15,
    filterBoost: 1800,
    wave: 'square',
  },
  {
    id: 'eng-17',
    name: 'Mad Max Warp V24',
    note: 'Built for Mad Max — true overtaking pace & huge DRS surge',
    price: 850000,
    speedBonus: 68,
    accelMult: 2.45,
    drsBonusAdd: 30,
    pitchMult: 2.35,
    filterBoost: 2100,
    wave: 'sawtooth',
    madMaxCapable: true,
  },
];

export type TyreId = 'soft' | 'medium' | 'hard' | 'wet';

export interface TyreSpec {
  id: TyreId;
  name: string;
  shortLabel: string;
  color: string;
  price: number;
  wearMult: number; // higher = wears faster
  speedMult: number;
  handlingMult: number;
  offTrackGrip: number; // grass multiplier (default 0.56)
  description: string;
}

export const TYRE_CATALOG: TyreSpec[] = [
  {
    id: 'soft',
    name: 'Soft Compound',
    shortLabel: 'Soft',
    color: '#ef4444',
    price: 0,
    wearMult: 1.45,
    speedMult: 1.04,
    handlingMult: 1.06,
    offTrackGrip: 0.54,
    description: 'Fastest grip & launch, quickest tyre wear',
  },
  {
    id: 'medium',
    name: 'Medium Compound',
    shortLabel: 'Medium',
    color: '#facc15',
    price: 12000,
    wearMult: 0.92,
    speedMult: 1.0,
    handlingMult: 1.0,
    offTrackGrip: 0.6,
    description: 'Balanced pace & steady race durability',
  },
  {
    id: 'hard',
    name: 'Hard Compound',
    shortLabel: 'Hard',
    color: '#f8fafc',
    price: 25000,
    wearMult: 0.56,
    speedMult: 0.96,
    handlingMult: 0.96,
    offTrackGrip: 0.64,
    description: 'Longest tyre life, great for 5-10 lap runs',
  },
  {
    id: 'wet',
    name: 'Wet All-Weather',
    shortLabel: 'Wet',
    color: '#38bdf8',
    price: 35000,
    wearMult: 0.78,
    speedMult: 0.95,
    handlingMult: 1.04,
    offTrackGrip: 0.86,
    description: 'High stability off-track & hairpin control',
  },
];

export type AccessorySlot = 'aero' | 'brakes' | 'ers' | 'crash';

export interface AccessorySpec {
  id: string;
  slot: AccessorySlot;
  name: string;
  price: number;
  handlingBonus: number;
  drsBonusAdd: number;
  brakeBonus: number;
  pitDurationMult: number;
  accelMult: number;
  crashAllowance?: number;
  summary: string;
}

export const ACCESSORY_CATALOG: AccessorySpec[] = [
  {
    id: 'aero-1',
    slot: 'aero',
    name: 'Standard Wing',
    price: 0,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    summary: 'Factory downforce setup',
  },
  {
    id: 'aero-2',
    slot: 'aero',
    name: 'Carbon Aero Kit',
    price: 22000,
    handlingBonus: 0.14,
    drsBonusAdd: 3,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    summary: '+Sharp turn-in & +14 km/h DRS',
  },
  {
    id: 'aero-3',
    slot: 'aero',
    name: 'Active Aero X',
    price: 75000,
    handlingBonus: 0.28,
    drsBonusAdd: 7,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    summary: 'Max corner grip & +32 km/h DRS',
  },
  {
    id: 'brakes-1',
    slot: 'brakes',
    name: 'Steel Brakes',
    price: 0,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    summary: 'Standard calipers & pit jacks',
  },
  {
    id: 'brakes-2',
    slot: 'brakes',
    name: 'Ceramic Brakes',
    price: 18000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0.85,
    pitDurationMult: 0.82,
    accelMult: 1.0,
    summary: 'Harder braking & -18% pit time',
  },
  {
    id: 'brakes-3',
    slot: 'brakes',
    name: 'Carbon Pit Kit',
    price: 60000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 1.6,
    pitDurationMult: 0.62,
    accelMult: 1.0,
    summary: 'Pro stopping & lightning pits',
  },
  {
    id: 'ers-1',
    slot: 'ers',
    name: 'Standard ERS',
    price: 0,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    summary: 'Stock hybrid recovery',
  },
  {
    id: 'ers-2',
    slot: 'ers',
    name: 'Rapid ERS Cell',
    price: 30000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.12,
    summary: '+12% launch & exit acceleration',
  },
  {
    id: 'ers-3',
    slot: 'ers',
    name: 'Hyper Boost ERS',
    price: 95000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.26,
    summary: '+26% electric boost surge',
  },
  {
    id: 'crash-2',
    slot: 'crash',
    name: '2 Crash Guard',
    price: 0,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    crashAllowance: 2,
    summary: 'Stops 2s after 2 rival crashes',
  },
  {
    id: 'crash-3',
    slot: 'crash',
    name: '3 Crash Package',
    price: 10000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    crashAllowance: 3,
    summary: 'Stops 2s after 3 rival crashes',
  },
  {
    id: 'crash-4',
    slot: 'crash',
    name: '4 Crash Package',
    price: 22000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    crashAllowance: 4,
    summary: 'Stops 2s after 4 rival crashes',
  },
  {
    id: 'crash-6',
    slot: 'crash',
    name: '6 Crash Package',
    price: 45000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    crashAllowance: 6,
    summary: 'Stops 2s after 6 rival crashes',
  },
  {
    id: 'crash-8',
    slot: 'crash',
    name: '8 Crash Package',
    price: 80000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    crashAllowance: 8,
    summary: 'Stops 2s after 8 rival crashes',
  },
  {
    id: 'crash-10',
    slot: 'crash',
    name: '10 Crash Package',
    price: 125000,
    handlingBonus: 0,
    drsBonusAdd: 0,
    brakeBonus: 0,
    pitDurationMult: 1.0,
    accelMult: 1.0,
    crashAllowance: 10,
    summary: 'Stops 2s after 10 rival crashes',
  },
];

export const DEFAULT_EQUIPPED_ACCESSORIES: Record<AccessorySlot, string> = {
  aero: 'aero-1',
  brakes: 'brakes-1',
  ers: 'ers-1',
  crash: 'crash-2',
};

export interface TeamPrincipalSpec {
  id: string;
  name: string;
  role: string;
  price: number;
  pitDurationMult: number;
  tyreWearMult: number;
  prizeBonusMult: number;
  pitFeeDiscountMult: number;
  voicePitch: number;
  voiceRate: number;
  accentColor: string;
  summary: string;
}

export const STOCK_PRINCIPAL: TeamPrincipalSpec = {
  id: 'tp-0',
  name: 'Race Engineer',
  role: 'Stock Pit Wall',
  price: 0,
  pitDurationMult: 1.0,
  tyreWearMult: 1.0,
  prizeBonusMult: 1.0,
  pitFeeDiscountMult: 1.0,
  voicePitch: 1.0,
  voiceRate: 1.06,
  accentColor: '#94A3B8',
  summary: 'Standard pit wall & radio calls',
};

export const TEAM_PRINCIPAL_CATALOG: TeamPrincipalSpec[] = [
  {
    id: 'tp-1',
    name: 'Alex Mercer',
    role: 'Club Strategist',
    price: 8000,
    pitDurationMult: 0.94,
    tyreWearMult: 0.98,
    prizeBonusMult: 1.05,
    pitFeeDiscountMult: 0.92,
    voicePitch: 0.94,
    voiceRate: 1.06,
    accentColor: '#38BDF8',
    summary: '-6% pit time · -8% crew fee · +5% prize',
  },
  {
    id: 'tp-2',
    name: 'Elena Vance',
    role: 'Telemetry Analyst',
    price: 16000,
    pitDurationMult: 0.91,
    tyreWearMult: 0.96,
    prizeBonusMult: 1.08,
    pitFeeDiscountMult: 0.88,
    voicePitch: 1.16,
    voiceRate: 1.08,
    accentColor: '#F472B6',
    summary: '-9% pit time · -12% crew fee · +8% prize',
  },
  {
    id: 'tp-3',
    name: 'Marco Bellini',
    role: 'Tifosi Tactician',
    price: 28000,
    pitDurationMult: 0.88,
    tyreWearMult: 0.94,
    prizeBonusMult: 1.1,
    pitFeeDiscountMult: 0.84,
    voicePitch: 0.88,
    voiceRate: 1.1,
    accentColor: '#EF4444',
    summary: '-12% pit time · -6% tyre wear · +10% prize',
  },
  {
    id: 'tp-4',
    name: 'Kenji Sato',
    role: 'Data Chief',
    price: 44000,
    pitDurationMult: 0.85,
    tyreWearMult: 0.93,
    prizeBonusMult: 1.12,
    pitFeeDiscountMult: 0.8,
    voicePitch: 1.02,
    voiceRate: 1.12,
    accentColor: '#22D3EE',
    summary: '-15% pit time · -20% crew fee · +12% prize',
  },
  {
    id: 'tp-5',
    name: 'Claire Moreau',
    role: 'Endurance Director',
    price: 68000,
    pitDurationMult: 0.82,
    tyreWearMult: 0.9,
    prizeBonusMult: 1.15,
    pitFeeDiscountMult: 0.76,
    voicePitch: 1.12,
    voiceRate: 1.04,
    accentColor: '#A78BFA',
    summary: '-18% pit time · -10% tyre wear · +15% prize',
  },
  {
    id: 'tp-6',
    name: 'Viktor Lindqvist',
    role: 'Nordic Principal',
    price: 98000,
    pitDurationMult: 0.79,
    tyreWearMult: 0.89,
    prizeBonusMult: 1.18,
    pitFeeDiscountMult: 0.72,
    voicePitch: 0.82,
    voiceRate: 1.02,
    accentColor: '#34D399',
    summary: '-21% pit time · -28% crew fee · +18% prize',
  },
  {
    id: 'tp-7',
    name: 'Sofia Alvarez',
    role: 'Paddock Boss',
    price: 138000,
    pitDurationMult: 0.76,
    tyreWearMult: 0.88,
    prizeBonusMult: 1.22,
    pitFeeDiscountMult: 0.68,
    voicePitch: 1.18,
    voiceRate: 1.1,
    accentColor: '#FB923C',
    summary: '-24% pit time · -32% crew fee · +22% prize',
  },
  {
    id: 'tp-8',
    name: "Liam O'Connor",
    role: 'Pit Wall Veteran',
    price: 185000,
    pitDurationMult: 0.74,
    tyreWearMult: 0.87,
    prizeBonusMult: 1.25,
    pitFeeDiscountMult: 0.64,
    voicePitch: 0.9,
    voiceRate: 1.08,
    accentColor: '#10B981',
    summary: '-26% pit time · -13% tyre wear · +25% prize',
  },
  {
    id: 'tp-9',
    name: 'Nadia Al-Mansoor',
    role: 'Title Architect',
    price: 250000,
    pitDurationMult: 0.71,
    tyreWearMult: 0.86,
    prizeBonusMult: 1.28,
    pitFeeDiscountMult: 0.58,
    voicePitch: 1.1,
    voiceRate: 1.06,
    accentColor: '#FACC15',
    summary: '-29% pit time · -42% crew fee · +28% prize',
  },
  {
    id: 'tp-10',
    name: 'Julian Sterling',
    role: 'Works Mogul',
    price: 340000,
    pitDurationMult: 0.68,
    tyreWearMult: 0.85,
    prizeBonusMult: 1.32,
    pitFeeDiscountMult: 0.54,
    voicePitch: 0.85,
    voiceRate: 1.05,
    accentColor: '#60A5FA',
    summary: '-32% pit time · -46% crew fee · +32% prize',
  },
  {
    id: 'tp-11',
    name: 'Aurelia Thorne',
    role: 'Apex Legend Boss',
    price: 460000,
    pitDurationMult: 0.64,
    tyreWearMult: 0.83,
    prizeBonusMult: 1.38,
    pitFeeDiscountMult: 0.5,
    voicePitch: 1.06,
    voiceRate: 1.07,
    accentColor: '#F59E0B',
    summary: '-36% pit time · -50% crew fee · +38% prize',
  },
];

export const QUALIFYING_DURATION_MS = 60000;

export interface QualifyingEntry {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  lapTimeMs: number | null;
  position: number;
}

export interface CombinedCarStats {
  car: CarSpec;
  engine: EngineSpec;
  tyre: TyreSpec;
  principal: TeamPrincipalSpec;
  topSpeed: number;
  accelRate: number;
  handling: number;
  drsBonus: number;
  tyreWearMult: number;
  brakeRate: number;
  offTrackGrip: number;
  pitDurationMult: number;
  maxCrashes: number;
}

export function getCarById(id: string): CarSpec {
  return CAR_CATALOG.find((c) => c.id === id) ?? CAR_CATALOG[0];
}

export function getEngineById(id: string): EngineSpec {
  return ENGINE_CATALOG.find((e) => e.id === id) ?? ENGINE_CATALOG[0];
}

export function getTyreById(id: string): TyreSpec {
  return TYRE_CATALOG.find((t) => t.id === id) ?? TYRE_CATALOG[0];
}

export function getAccessoryById(id: string): AccessorySpec | undefined {
  return ACCESSORY_CATALOG.find((a) => a.id === id);
}

export function getPrincipalById(id: string | null | undefined): TeamPrincipalSpec {
  if (!id) return STOCK_PRINCIPAL;
  return TEAM_PRINCIPAL_CATALOG.find((p) => p.id === id) ?? STOCK_PRINCIPAL;
}

export function getCombinedCarStats(
  carId: string,
  engineId: string,
  tyreId: TyreId = 'soft',
  accessories: Record<AccessorySlot, string> = DEFAULT_EQUIPPED_ACCESSORIES,
  principalId: string | null = null
): CombinedCarStats {
  const car = getCarById(carId);
  const engine = getEngineById(engineId);
  const tyre = getTyreById(tyreId);
  const principal = getPrincipalById(principalId);
  const aero = getAccessoryById(accessories.aero);
  const brakes = getAccessoryById(accessories.brakes);
  const ers = getAccessoryById(accessories.ers);
  const crash = getAccessoryById(accessories.crash);

  const handlingBonus = aero?.handlingBonus ?? 0;
  const drsAcc = aero?.drsBonusAdd ?? 0;
  const brakeBonus = brakes?.brakeBonus ?? 0;
  const pitDurationMult = (brakes?.pitDurationMult ?? 1.0) * principal.pitDurationMult;
  const ersAccel = ers?.accelMult ?? 1.0;
  const maxCrashes = crash?.crashAllowance ?? 2;

  return {
    car,
    engine,
    tyre,
    principal,
    topSpeed: (car.topSpeed + engine.speedBonus) * tyre.speedMult,
    accelRate: car.accelRate * engine.accelMult * ersAccel,
    handling: (car.handling + handlingBonus) * tyre.handlingMult,
    drsBonus: car.drsBonus + engine.drsBonusAdd + drsAcc,
    tyreWearMult: car.tyreWearMult * tyre.wearMult * principal.tyreWearMult,
    brakeRate: car.brakeRate + brakeBonus,
    offTrackGrip: tyre.offTrackGrip,
    pitDurationMult,
    maxCrashes,
  };
}

export interface RacePayoutBreakdown {
  position: number;
  baseReward: number;
  winBonus: number;
  difficultyLabel: string;
  difficultyMult: number;
  lapBonus: number;
  principalBonus: number;
  totalEarned: number;
  newBalance: number;
}

export function calculateRacePayout(
  position: number,
  difficulty: Difficulty,
  totalLaps: number,
  currentCash: number,
  principalPrizeMult = 1.0
): RacePayoutBreakdown {
  const posTable = [35000, 26000, 20000, 16000, 13000, 10500, 8500, 7000, 5800, 4800, 4000];
  const baseReward = posTable[Math.min(posTable.length - 1, Math.max(0, position - 1))];
  const winBonus = position === 1 ? 15000 : position === 2 ? 5000 : position === 3 ? 2000 : 0;
  const diffMult =
    difficulty === 'mad_max'
      ? 3.8
      : difficulty === 'max_playing'
      ? 2.6
      : difficulty === 'legend'
      ? 1.85
      : difficulty === 'pro'
      ? 1.35
      : 1.0;
  const lapBonus = Math.max(0, totalLaps - 1) * (position === 1 ? 5500 : 2800);
  const rawBase = (baseReward + winBonus + lapBonus) * diffMult;
  const baseTotal = Math.round(rawBase / 500) * 500;
  const totalEarned = Math.round((rawBase * principalPrizeMult) / 500) * 500;
  const principalBonus = Math.max(0, totalEarned - baseTotal);
  return {
    position,
    baseReward,
    winBonus,
    difficultyLabel: DIFFICULTY_CONFIGS[difficulty].label,
    difficultyMult: diffMult,
    lapBonus,
    principalBonus,
    totalEarned,
    newBalance: currentCash + totalEarned,
  };
}

export const PIT_CREW_FEE_PER_STOP = 2500;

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
  weather: WeatherId;
  trackMode: TrackMode;
  team: TeamConfig;
  position: number;
  totalCars: number;
  tyreWear: number;
  drsAvailable: boolean;
  drsActive: boolean;
  handbrakeActive: boolean;
  inPit: boolean;
  inPitLane: boolean;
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
  ownedTyreIds: TyreId[];
  activeTyreId: TyreId;
  ownedAccessoryIds: string[];
  equippedAccessoryIds: Record<AccessorySlot, string>;
  ownedPrincipalIds: string[];
  equippedPrincipalId: string | null;
  maxPlayingUnlocked: boolean;
  madMaxUnlocked: boolean;
  racePaused: boolean;
  radioSpeaking: boolean;
  qualifyingTimeLeftMs: number;
  qualifyingBestMs: number | null;
  qualifyingTargetMs: number;
  qualifyingResults: QualifyingEntry[];
  qualiPosition: number;
  rivalCrashCount: number;
  maxCrashes: number;
  crashPenaltyTimer: number;
  pitStopMenuOpen: boolean;
  rivalsInPit: number;
  lastPayout: RacePayoutBreakdown | null;
  podiumSequence: PodiumSequence;
  podiumExitStage: PodiumExitStage;
  pitStopsCount: number;
  pitFeePending: boolean;
  pitFeeCountdown: number;
  pitFeeAmount: number;
  pitFeePaid: boolean;
  retirePromptOpen: boolean;
}

export interface TrackWaypoint {
  x: number;
  z: number;
}

// Extended GP circuit sized to house the full 11-bay pit lane along the start straight
export const TRACK_WAYPOINTS: TrackWaypoint[] = [
  { x: 0, z: 0 },
  { x: 0, z: 185 },
  { x: 0, z: 265 },
  { x: 85, z: 365 },
  { x: 245, z: 365 },
  { x: 335, z: 265 },
  { x: 335, z: -85 },
  { x: 245, z: -185 },
  { x: 85, z: -185 },
  { x: 0, z: -85 },
];

export const CUSTOM_TRACK_PRESETS: { id: string; label: string; points: TrackWaypoint[] }[] = [
  {
    id: 'hairpin',
    label: 'Hairpin GP',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: 210 },
      { x: 90, z: 315 },
      { x: 255, z: 290 },
      { x: 295, z: 150 },
      { x: 185, z: 90 },
      { x: 310, z: -40 },
      { x: 255, z: -175 },
      { x: 90, z: -170 },
      { x: 0, z: -80 },
    ],
  },
  {
    id: 'oval',
    label: 'Speed Oval',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: 225 },
      { x: 115, z: 335 },
      { x: 265, z: 225 },
      { x: 265, z: -45 },
      { x: 115, z: -155 },
      { x: 0, z: -55 },
    ],
  },
  {
    id: 'sweep',
    label: 'Fast Sweep',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: 220 },
      { x: 120, z: 345 },
      { x: 315, z: 320 },
      { x: 375, z: 135 },
      { x: 310, z: -135 },
      { x: 125, z: -205 },
      { x: 0, z: -100 },
    ],
  },
  {
    id: 'chicane',
    label: 'Chicane Ring',
    points: [
      { x: 0, z: 0 },
      { x: 0, z: 215 },
      { x: 105, z: 300 },
      { x: 185, z: 220 },
      { x: 290, z: 295 },
      { x: 355, z: 145 },
      { x: 335, z: -85 },
      { x: 225, z: -185 },
      { x: 115, z: -100 },
      { x: 0, z: -115 },
    ],
  },
];

export const DEFAULT_CUSTOM_WAYPOINTS: TrackWaypoint[] = CUSTOM_TRACK_PRESETS[0].points;

export const MIN_CUSTOM_WAYPOINTS = 4;
export const MAX_CUSTOM_WAYPOINTS = 24;

export interface PitBayMeta {
  index: number; // 0 = player, 1..10 = rivals
  x: number;
  z: number;
  angle: number;
  localZ: number;
}

export interface ObbObstacle {
  kind: 'obb';
  label: string;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  angle: number;
}

export interface CircleObstacle {
  kind: 'circle';
  label: string;
  x: number;
  z: number;
  radius: number;
}

export type WorldObstacle = ObbObstacle | CircleObstacle;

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
  pitSide: -1 | 1;
  pitLocalX: number;
  pitLaneStartZ: number;
  pitLaneEndZ: number;
  pitBays: PitBayMeta[];
  drsStartT: number;
  drsEndT: number;
  drsLineX: number;
  drsLineZ: number;
  drsLineAngle: number;
  lengthMeters: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  obstacles: WorldObstacle[];
}

export const ROAD_HALF_WIDTH = 14.5;
export const KERB_HALF_WIDTH = 16.2;
export const TOTAL_LAPS = DEFAULT_LAPS;

export const PIT_BAY_SPACING = 12.0;
export const PIT_FIRST_BAY_Z = 20.0;
export const PLAYER_PIT_BAY_INDEX = 10; // Final bay at the end of the pit lane
export const PIT_LANE_START_Z = -18.0;
export const PIT_LANE_END_Z = 178.0;
export const PIT_BOX_POS = { x: -22.8, z: PIT_FIRST_BAY_Z + PLAYER_PIT_BAY_INDEX * PIT_BAY_SPACING };
export const PIT_TRIGGER_RADIUS = 9.0;
export const PIT_MAX_ENTRY_SPEED = 22.0;
export const PIT_DURATION = 2.4;

export function getPitBayLocalZ(bayIndex: number): number {
  return PIT_FIRST_BAY_Z + bayIndex * PIT_BAY_SPACING;
}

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

export const PIT_SPEED_LIMIT_KMH = 60;
export const PIT_LANE_SPEED_LIMIT = PIT_SPEED_LIMIT_KMH / PLAYER_CONFIG.speedToKmh;
