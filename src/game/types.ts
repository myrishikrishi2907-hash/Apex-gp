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
  { id: 'rival-1', name: 'Blue Bull #1', x: -4.5, z: -10.0, speed: 50.0, color: '#005AFF', accent: '#FFD700', number: '1' },
  { id: 'rival-2', name: 'Papaya #4', x: 4.5, z: -18.0, speed: 48.0, color: '#FF8000', accent: '#111827', number: '4' },
  { id: 'rival-3', name: 'Silver Arrow #63', x: -4.5, z: -26.0, speed: 46.5, color: '#00D2BE', accent: '#0F172A', number: '63' },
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
