/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Flame,
  Lock,
  Map as MapIcon,
  Minus,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Snowflake,
  Sun,
  Sunset,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import { GaragePanel } from './components/GaragePanel';
import { Minimap } from './components/Minimap';
import { TrackBuilderModal } from './components/TrackBuilderModal';
import { F1GameEngine } from './game/engine';
import {
  CAR_CATALOG,
  DEFAULT_CUSTOM_WAYPOINTS,
  DEFAULT_EQUIPPED_ACCESSORIES,
  DEFAULT_LAPS,
  DEFAULT_TEAM_CONFIG,
  DIFFICULTY_CONFIGS,
  ENGINE_CATALOG,
  formatMoney,
  getCarById,
  getMaxLapsForDifficulty,
  getPrincipalById,
  getTyreById,
  MAD_MAX_UNLOCK_COST,
  MAX_PLAYING_UNLOCK_COST,
  MIN_LAPS,
  QUALIFYING_DURATION_MS,
  RIVAL_CONFIGS,
  STARTING_CASH,
  TYRE_CATALOG,
  WEATHER_CONFIGS,
  WEATHER_LIST,
  type Difficulty,
  type HudSnapshot,
  type TrackMeta,
  type TrackMode,
  type TrackWaypoint,
  type WeatherId,
} from './game/types';

const DIFFICULTY_LIST: Difficulty[] = ['rookie', 'pro', 'legend', 'max_playing', 'mad_max'];

function WeatherIcon({ id, className = 'w-3.5 h-3.5' }: { id: WeatherId; className?: string }) {
  switch (id) {
    case 'pleasant':
      return <Sun className={className} />;
    case 'hot':
      return <Flame className={className} />;
    case 'wet':
      return <CloudRain className={className} />;
    case 'sunset':
      return <Sunset className={className} />;
    case 'fog':
      return <CloudFog className={className} />;
    case 'night':
      return <Moon className={className} />;
    case 'snow':
      return <Snowflake className={className} />;
  }
}

function formatRaceTime(ms: number): string {
  const clamped = Math.max(0, ms);
  const mins = Math.floor(clamped / 60000);
  const secs = Math.floor((clamped % 60000) / 1000);
  const tenths = Math.floor((clamped % 1000) / 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(tenths).padStart(2, '0')}`;
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'ready',
  speedKmh: 0,
  gear: 1,
  rpmRatio: 0,
  lap: 1,
  totalLaps: DEFAULT_LAPS,
  difficulty: 'pro',
  weather: 'pleasant',
  trackMode: 'normal',
  team: { ...DEFAULT_TEAM_CONFIG },
  position: 1,
  totalCars: RIVAL_CONFIGS.length + 1,
  tyreWear: 100,
  drsAvailable: false,
  drsActive: false,
  handbrakeActive: false,
  inPit: false,
  inPitLane: false,
  pitTimer: 0,
  pitHint: false,
  pitCrewActive: false,
  lightsLit: 0,
  radioMsg: 'Configure your race or press Start Race.',
  radioAccent: 'gold',
  lapTimeMs: 0,
  bestLapMs: null,
  totalRaceMs: 0,
  cameraMode: 'chase',
  muted: false,
  minimapCars: [],
  results: [],
  offTrack: false,
  cash: STARTING_CASH,
  ownedCarIds: [CAR_CATALOG[0].id],
  ownedEngineIds: [ENGINE_CATALOG[0].id],
  equippedCarId: CAR_CATALOG[0].id,
  equippedEngineId: ENGINE_CATALOG[0].id,
  ownedTyreIds: ['soft'],
  activeTyreId: 'soft',
  ownedAccessoryIds: ['aero-1', 'brakes-1', 'ers-1', 'crash-2'],
  equippedAccessoryIds: { ...DEFAULT_EQUIPPED_ACCESSORIES },
  qualifyingTimeLeftMs: QUALIFYING_DURATION_MS,
  qualifyingBestMs: null,
  qualifyingTargetMs: 0,
  qualifyingResults: [],
  qualiPosition: 1,
  rivalCrashCount: 0,
  maxCrashes: 2,
  crashPenaltyTimer: 0,
  pitStopMenuOpen: false,
  rivalsInPit: 0,
  lastPayout: null,
  podiumSequence: 'none',
  podiumExitStage: 'climbing',
  pitStopsCount: 0,
  pitFeePending: false,
  pitFeeCountdown: 0,
  pitFeeAmount: 0,
  pitFeePaid: false,
  retirePromptOpen: false,
  ownedPrincipalIds: [],
  equippedPrincipalId: null,
  maxPlayingUnlocked: false,
  madMaxUnlocked: false,
  racePaused: false,
  radioSpeaking: false,
};

const RADIO_BORDER: Record<HudSnapshot['radioAccent'], string> = {
  gold: 'border-amber-400/60 text-amber-300',
  green: 'border-emerald-400/60 text-emerald-300',
  red: 'border-red-500/70 text-red-300',
  cyan: 'border-sky-400/60 text-sky-200',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<F1GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [trackOutline, setTrackOutline] = useState<{ x: number; z: number }[]>([]);
  const [trackMeta, setTrackMeta] = useState<TrackMeta | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [trackBuilderOpen, setTrackBuilderOpen] = useState(false);
  const [customDraftPoints, setCustomDraftPoints] = useState<TrackWaypoint[]>(DEFAULT_CUSTOM_WAYPOINTS);
  const [webglError, setWebglError] = useState(false);
  const [showFullResults, setShowFullResults] = useState(false);

  const syncTrackVisuals = () => {
    const engine = engineRef.current;
    if (!engine) return;
    setTrackOutline(engine.getTrackOutline());
    setTrackMeta(engine.getTrackMeta());
  };

  const handleSelectTrackMode = (mode: TrackMode) => {
    engineRef.current?.setTrackMode(mode);
    syncTrackVisuals();
  };

  const handleOpenTrackBuilder = () => {
    const pts = engineRef.current?.getCustomTrackWaypoints() ?? DEFAULT_CUSTOM_WAYPOINTS;
    setCustomDraftPoints(pts);
    setTrackBuilderOpen(true);
  };

  const handleSaveCustomTrack = (points: TrackWaypoint[]) => {
    engineRef.current?.setCustomTrackWaypoints(points);
    syncTrackVisuals();
    setTrackBuilderOpen(false);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: F1GameEngine | null = null;
    try {
      engine = new F1GameEngine(
        container,
        (snapshot) => setHud(snapshot),
        () => setWebglError(true)
      );
      engineRef.current = engine;
      setTrackOutline(engine.getTrackOutline());
      setTrackMeta(engine.getTrackMeta());
    } catch {
      setWebglError(true);
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const tyreColor =
    hud.tyreWear > 50 ? 'bg-emerald-400' : hud.tyreWear > 30 ? 'bg-amber-400' : 'bg-red-500';
  const tyreTextColor =
    hud.tyreWear > 50 ? 'text-emerald-300' : hud.tyreWear > 30 ? 'text-amber-300' : 'text-red-400';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0e13]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Fallback when WebGL is unavailable */}
      {webglError && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0e13] text-center p-6">
          <h1 className="font-display text-2xl font-bold text-white mb-2">
            WebGL Unavailable
          </h1>
          <p className="text-sm text-slate-400 max-w-md">
            This browser cannot initialize a 3D WebGL viewport. Try enabling hardware acceleration or opening in a modern desktop browser.
          </p>
        </div>
      )}

      {/* Top-Left Telemetry Readout (adapts cleanly to Qualifying vs Race) */}
      {!webglError && hud.phase !== 'garage' && (
        <div className="pointer-events-none absolute top-4 left-4 z-10 w-[240px] bg-[#0d1016]/86 border border-white/12 rounded-xl p-3.5 shadow-lg">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="flex items-center gap-1.5 font-display text-xs font-semibold tracking-wide text-slate-200 truncate">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: hud.team.primaryColor }}
              />
              <span className="truncate">{hud.team.name.trim() || 'Your Team'}</span>
            </span>
            <span className="font-mono-num text-xs font-bold text-white shrink-0">
              P{hud.phase === 'qualifying' ? hud.qualiPosition : hud.position}/{hud.totalCars}
            </span>
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400 mb-1">
            <span>
              <span
                className={`font-bold mr-1.5 ${
                  hud.phase === 'qualifying' ? 'text-sky-300' : 'text-red-400'
                }`}
              >
                {hud.phase === 'qualifying' ? 'QUALI' : 'RACE'}
              </span>
              #{hud.team.number} · {DIFFICULTY_CONFIGS[hud.difficulty].label} · {hud.trackMode === 'custom' ? 'Own' : 'Normal'}
            </span>
            <span className="font-bold text-emerald-400">{formatMoney(hud.cash)}</span>
          </div>

          <div className="flex items-baseline justify-between gap-2 my-1">
            {hud.inPit ? (
              <div className="font-mono-num text-2xl font-bold text-amber-300">
                PIT {hud.pitTimer.toFixed(1)}s
              </div>
            ) : hud.crashPenaltyTimer > 0 ? (
              <div className="font-mono-num text-xl font-bold text-red-400">
                STOP {hud.crashPenaltyTimer.toFixed(1)}s
              </div>
            ) : (
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono-num text-3xl font-bold text-white leading-none">
                  {hud.speedKmh}
                </span>
                <span className="text-[11px] font-medium text-slate-400">KM/H</span>
              </div>
            )}
            <span className="font-mono-num text-sm font-bold text-slate-200">
              G{hud.gear < 0 ? 'R' : hud.gear}
            </span>
          </div>

          {/* Minimal RPM bar */}
          <div className="w-full h-1.5 bg-white/10 rounded-sm overflow-hidden mb-2.5">
            <div
              className="h-full transition-transform duration-75 origin-left"
              style={{
                transform: `scaleX(${Math.max(0.02, hud.rpmRatio)})`,
                backgroundColor:
                  hud.crashPenaltyTimer > 0
                    ? '#ef4444'
                    : hud.drsActive
                    ? '#10b981'
                    : hud.rpmRatio > 0.85
                    ? '#ef4444'
                    : '#f8fafc',
              }}
            />
          </div>

          <div className="space-y-1.5 text-xs">
            {hud.phase === 'qualifying' ? (
              <>
                <div className="flex items-center justify-between text-slate-200">
                  <span className="text-sky-300">Quali Left</span>
                  <span className="font-mono-num font-bold text-white">
                    {formatRaceTime(hud.qualifyingTimeLeftMs)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Quali Best</span>
                  <span className="font-mono-num font-bold text-emerald-300">
                    {hud.qualifyingBestMs !== null ? formatRaceTime(hud.qualifyingBestMs) : '--:--.--'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Pole Target</span>
                  <span className="font-mono-num text-amber-300">
                    {formatRaceTime(hud.qualifyingTargetMs)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between text-slate-200">
                <span className="text-slate-400">Lap</span>
                <span className="font-mono-num font-bold">
                  {hud.lap} / {hud.totalLaps}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-400">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                  style={{ backgroundColor: getTyreById(hud.activeTyreId).color }}
                />
                {getTyreById(hud.activeTyreId).shortLabel} Tyres
              </span>
              <span className={`font-mono-num font-bold ${tyreTextColor}`}>{hud.tyreWear}%</span>
            </div>
            <div className="w-full h-1 bg-white/10 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-transform duration-150 origin-left ${tyreColor}`}
                style={{ transform: `scaleX(${Math.max(0, hud.tyreWear / 100)})` }}
              />
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <span className="text-slate-400">DRS</span>
              <span
                className={`font-mono-num font-bold ${
                  hud.drsActive
                    ? 'text-emerald-400'
                    : hud.drsAvailable
                    ? 'text-emerald-300'
                    : 'text-slate-500'
                }`}
              >
                {hud.drsActive ? 'Open' : hud.drsAvailable ? 'Ready [E]' : 'Locked'}
              </span>
            </div>

            {hud.phase === 'racing' && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Rival Hits</span>
                <span
                  className={`font-mono-num font-bold ${
                    hud.crashPenaltyTimer > 0
                      ? 'text-red-400'
                      : hud.rivalCrashCount >= hud.maxCrashes - 1
                      ? 'text-amber-300'
                      : 'text-slate-200'
                  }`}
                >
                  {hud.crashPenaltyTimer > 0
                    ? 'PENALTY'
                    : `${hud.rivalCrashCount} / ${hud.maxCrashes}`}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 truncate pr-2">Car</span>
              <span className="font-mono-num text-slate-200 truncate">
                {getCarById(hud.equippedCarId).name}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Climate</span>
              <span className="flex items-center gap-1 font-mono-num text-slate-200">
                <WeatherIcon id={hud.weather} className="w-3 h-3 shrink-0" />
                {WEATHER_CONFIGS[hud.weather].label} · {WEATHER_CONFIGS[hud.weather].tempLabel}
              </span>
            </div>

            {hud.handbrakeActive && (
              <div className="text-[10px] font-mono-num font-bold text-amber-300 text-right">
                HANDBRAKE [SPACE]
              </div>
            )}

            {(hud.phase === 'racing' || hud.phase === 'qualifying') && (
              <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[11px]">
                <span className="text-slate-400">Lap Time</span>
                <span className="font-mono-num text-white">{formatRaceTime(hud.lapTimeMs)}</span>
              </div>
            )}
            {hud.phase === 'racing' && hud.bestLapMs !== null && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Best</span>
                <span className="font-mono-num text-sky-300">{formatRaceTime(hud.bestLapMs)}</span>
              </div>
            )}
            {hud.inPitLane && !hud.inPit && (hud.phase === 'racing' || hud.phase === 'qualifying') && (
              <div className="text-[10px] font-mono-num font-bold text-amber-300 pt-0.5 text-right">
                Pit lane · Bay at end
              </div>
            )}
            {hud.pitHint && !hud.inPit && (
              <div className="text-[10px] font-mono-num text-yellow-300 pt-0.5 text-right">
                Stop inside yellow box
              </div>
            )}
            {hud.phase === 'racing' && hud.rivalsInPit > 0 && (
              <div className="text-[10px] font-mono-num text-amber-300 pt-0.5 text-right">
                {hud.rivalsInPit} {hud.rivalsInPit === 1 ? 'rival' : 'rivals'} in pit lane
              </div>
            )}
          </div>

          {(hud.phase === 'racing' || hud.phase === 'qualifying' || hud.phase === 'lights') && (
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className={`pointer-events-auto mt-2 w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border shadow-lg transition-colors cursor-pointer ${
                hud.racePaused
                  ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 border-emerald-300'
                  : 'bg-[#0b0e13]/88 hover:bg-white/15 text-white border-white/15'
              }`}
            >
              {hud.racePaused ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Resume Race [P]
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause [P]
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Top-Center Engineer Radio & 5 Red Start Lights */}
      {!webglError && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2.5 max-w-[92vw]">
          <div
            className={`px-4 py-2 bg-[#0d1016]/88 border rounded-lg shadow-lg text-center ${
              RADIO_BORDER[hud.radioAccent]
            }`}
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium tracking-wide whitespace-nowrap">
              {hud.muted ? (
                <VolumeX className="w-3.5 h-3.5 opacity-60 shrink-0" />
              ) : (
                <Volume2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hud.radioSpeaking ? 'text-emerald-400 animate-pulse' : 'opacity-80'
                  }`}
                />
              )}
              <span className="opacity-75 mr-1 font-mono-num">
                {hud.equippedPrincipalId
                  ? `${getPrincipalById(hud.equippedPrincipalId).name} Radio`
                  : 'Radio'}
              </span>
              <span className="text-white">{hud.radioMsg}</span>
            </div>
          </div>

          {/* 5 Red Start Lights Gantry UI during launch */}
          {hud.phase === 'lights' && (
            <div className="flex items-center gap-3 px-5 py-3 bg-[#090b10]/94 border border-white/15 rounded-xl shadow-2xl">
              {[0, 1, 2, 3, 4].map((idx) => {
                const lit = idx < hud.lightsLit;
                return (
                  <div
                    key={idx}
                    className="w-8 h-8 rounded-full border-2 border-neutral-700 transition-colors duration-100"
                    style={{
                      backgroundColor: lit ? '#ff1a1a' : '#2a0808',
                      boxShadow: lit ? '0 0 18px rgba(255, 26, 26, 0.85)' : 'none',
                    }}
                  />
                );
              })}
            </div>
          )}

          {/* 1-Minute Qualifying Countdown Bar */}
          {hud.phase === 'qualifying' && (
            <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 bg-[#0b0e13]/92 border border-sky-400/50 rounded-xl shadow-xl">
              <div className="flex items-center gap-2 text-xs font-mono-num">
                <span className="text-sky-300 font-semibold">QUALI</span>
                <span className="text-base font-bold text-white tabular-nums">
                  {formatRaceTime(hud.qualifyingTimeLeftMs)}
                </span>
              </div>
              <div className="w-px h-4 bg-white/15" />
              <div className="text-[11px] font-mono-num text-slate-300 whitespace-nowrap">
                Best:{' '}
                <span className="text-emerald-300 font-bold">
                  {hud.qualifyingBestMs !== null ? formatRaceTime(hud.qualifyingBestMs) : '--:--.--'}
                </span>
                <span className="text-slate-500 mx-1.5">|</span>
                Pole:{' '}
                <span className="text-amber-300 font-bold">
                  {formatRaceTime(hud.qualifyingTargetMs)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.finishQualifying()}
                className="px-2.5 py-1 text-[11px] font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Finish Quali
              </button>
            </div>
          )}

          {hud.crashPenaltyTimer > 0 && hud.phase === 'racing' && (
            <div className="px-3.5 py-1.5 bg-[#2a0b0b]/95 border border-red-500/75 rounded-md text-xs font-semibold text-red-200">
              Crash penalty — stopped {hud.crashPenaltyTimer.toFixed(1)}s, then continue
            </div>
          )}
          {hud.offTrack && (hud.phase === 'racing' || hud.phase === 'qualifying') && hud.crashPenaltyTimer <= 0 && (
            <div className="px-3 py-1 bg-[#1f120b]/90 border border-amber-500/50 rounded-md text-xs font-medium text-amber-300">
              Off track — {Math.round(getTyreById(hud.activeTyreId).offTrackGrip * 100)}% grip
            </div>
          )}
        </div>
      )}

      {/* Top-Right Minimap (hidden while Garage panel or Podium ceremony is open) */}
      {!webglError &&
        hud.phase !== 'garage' &&
        !(hud.phase === 'finished' && hud.position <= 3) &&
        trackOutline.length > 0 && (
          <div className="pointer-events-none hidden sm:block absolute top-4 right-4 z-10">
            <Minimap outline={trackOutline} meta={trackMeta} cars={hud.minimapCars} />
          </div>
        )}

      {/* Garage & Dealership Panel (live 3D preview on the pit box & crew) */}
      {!webglError && hud.phase === 'garage' && (
        <GaragePanel
          team={hud.team}
          difficulty={hud.difficulty}
          totalLaps={hud.totalLaps}
          cash={hud.cash}
          ownedCarIds={hud.ownedCarIds}
          ownedEngineIds={hud.ownedEngineIds}
          equippedCarId={hud.equippedCarId}
          equippedEngineId={hud.equippedEngineId}
          ownedTyreIds={hud.ownedTyreIds}
          activeTyreId={hud.activeTyreId}
          ownedAccessoryIds={hud.ownedAccessoryIds}
          equippedAccessoryIds={hud.equippedAccessoryIds}
          ownedPrincipalIds={hud.ownedPrincipalIds}
          equippedPrincipalId={hud.equippedPrincipalId}
          maxPlayingUnlocked={hud.maxPlayingUnlocked}
          madMaxUnlocked={hud.madMaxUnlocked}
          onTeamChange={(t) => engineRef.current?.setTeamConfig(t)}
          onDifficultyChange={(d) => engineRef.current?.setDifficulty(d)}
          onLapsChange={(l) => engineRef.current?.setTotalLaps(l)}
          onSelectCar={(id) => engineRef.current?.buyOrEquipCar(id)}
          onSelectEngine={(id) => engineRef.current?.buyOrEquipEngine(id)}
          onSelectTyre={(id) => engineRef.current?.buyOrEquipTyre(id)}
          onSelectAccessory={(id) => engineRef.current?.buyOrEquipAccessory(id)}
          onSelectPrincipal={(id) => engineRef.current?.buyOrEquipPrincipal(id)}
          onClose={() => engineRef.current?.closeGarage()}
          onStartRace={() => engineRef.current?.startRace()}
        />
      )}

      {/* Ready Start & Race Setup Overlay */}
      {!webglError && hud.phase === 'ready' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center p-4">
          <div className="pointer-events-auto flex flex-col w-full max-w-[440px] bg-[#0b0e13]/88 border border-white/14 rounded-2xl px-6 py-5 shadow-2xl">
            <div className="text-center mb-3.5">
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Apex GP 3D
              </h1>
              <p className="text-xs text-slate-300 mt-1">
                {CAR_CATALOG.length} cars · {ENGINE_CATALOG.length} engines · <span className="text-emerald-400 font-mono-num font-bold">{formatMoney(hud.cash)}</span> · {RIVAL_CONFIGS.length} rivals
              </p>
            </div>

            <div className="space-y-3.5 mb-5">
              {/* Track Mode Selector (Normal Track vs Own Track) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-slate-300">Track</span>
                  <span className="text-[11px] font-mono-num text-slate-400">
                    {trackMeta ? `~${Math.round(trackMeta.lengthMeters)} m` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSelectTrackMode('normal')}
                    className={`flex flex-col items-start px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      hud.trackMode === 'normal'
                        ? 'bg-[#e10600]/20 border-[#e10600] text-white'
                        : 'bg-black/45 border-white/12 text-slate-300 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <span className="text-xs font-semibold">1. Normal Track</span>
                    <span className="text-[10px] text-slate-400">Classic GP circuit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (hud.trackMode === 'custom') {
                        handleOpenTrackBuilder();
                      } else {
                        handleSelectTrackMode('custom');
                      }
                    }}
                    className={`flex flex-col items-start px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      hud.trackMode === 'custom'
                        ? 'bg-emerald-500/18 border-emerald-400 text-white'
                        : 'bg-black/45 border-white/12 text-slate-300 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <span className="text-xs font-semibold">2. Own Track</span>
                    <span className="text-[10px] text-slate-400">
                      {hud.trackMode === 'custom' ? 'Click to edit layout' : 'Make & race your own'}
                    </span>
                  </button>
                </div>
                {hud.trackMode === 'custom' && (
                  <button
                    type="button"
                    onClick={handleOpenTrackBuilder}
                    className="mt-1.5 w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-400/35 rounded-lg transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Own Track Layout
                  </button>
                )}
              </div>

              {/* Team Name Quick Input */}
              <div className="flex items-end gap-2">
                <label className="flex-1 block">
                  <span className="block text-[11px] font-medium text-slate-300 mb-1">
                    Team Name
                  </span>
                  <input
                    type="text"
                    value={hud.team.name}
                    maxLength={24}
                    placeholder="Enter team name"
                    onChange={(e) =>
                      engineRef.current?.setTeamConfig({ ...hud.team, name: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm text-white bg-black/50 border border-white/15 rounded-lg focus:outline-none focus:border-white/50 placeholder:text-slate-500"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => engineRef.current?.openGarage()}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm border border-white/40"
                    style={{ backgroundColor: hud.team.primaryColor }}
                  />
                  Shop / Garage
                </button>
              </div>

              {/* Difficulty Segmented Selector */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-slate-300">Difficulty</span>
                  <span className="text-[11px] text-slate-400">
                    {DIFFICULTY_CONFIGS[hud.difficulty].description}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-1 p-1 bg-black/50 border border-white/12 rounded-lg">
                  {DIFFICULTY_LIST.map((lvl) => {
                    const active = hud.difficulty === lvl;
                    const isMaxPlay = lvl === 'max_playing';
                    const isMadMax = lvl === 'mad_max';
                    const cost = isMadMax ? MAD_MAX_UNLOCK_COST : MAX_PLAYING_UNLOCK_COST;
                    const locked =
                      (isMaxPlay && !hud.maxPlayingUnlocked) || (isMadMax && !hud.madMaxUnlocked);
                    const canUnlock = hud.cash >= cost;
                    const spanClass =
                      isMaxPlay || isMadMax ? 'sm:col-span-3' : 'sm:col-span-2';
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => engineRef.current?.setDifficulty(lvl)}
                        className={`flex flex-col items-center justify-center py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          isMadMax ? 'col-span-2' : ''
                        } ${spanClass} ${
                          active
                            ? isMadMax
                              ? 'bg-gradient-to-r from-red-700 via-rose-600 to-amber-500 text-white shadow'
                              : isMaxPlay
                              ? 'bg-gradient-to-r from-[#e10600] to-amber-500 text-white shadow'
                              : 'bg-[#e10600] text-white'
                            : locked
                            ? canUnlock
                              ? isMadMax
                                ? 'bg-rose-500/20 text-rose-200 border border-rose-400/50 hover:bg-rose-500/30'
                                : 'bg-amber-400/18 text-amber-300 border border-amber-400/45 hover:bg-amber-400/28'
                              : 'bg-black/35 text-slate-500 hover:bg-white/6'
                            : 'text-slate-400 hover:text-white hover:bg-white/8'
                        }`}
                      >
                        <span className="flex items-center gap-1 whitespace-nowrap">
                          {locked && <Lock className="w-3 h-3 shrink-0" />}
                          {DIFFICULTY_CONFIGS[lvl].label}
                        </span>
                        {locked && (
                          <span className="font-mono-num text-[9px] leading-none mt-0.5 opacity-90">
                            {formatMoney(cost)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Climate / Weather Selector (7 climates with dynamic track textures) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-slate-300">Climate / Weather</span>
                  <span className="text-[11px] text-slate-400">
                    {WEATHER_CONFIGS[hud.weather].tempLabel} · {WEATHER_CONFIGS[hud.weather].description}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
                  {WEATHER_LIST.map((wid) => {
                    const cfg = WEATHER_CONFIGS[wid];
                    const active = hud.weather === wid;
                    return (
                      <button
                        key={wid}
                        type="button"
                        onClick={() => engineRef.current?.setWeather(wid)}
                        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-500/22 border-sky-400 text-white'
                            : 'bg-black/45 border-white/10 text-slate-400 hover:text-white hover:bg-white/8'
                        }`}
                        title={`${cfg.label} (${cfg.tempLabel}) — ${cfg.description}`}
                      >
                        <WeatherIcon id={wid} className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate max-w-full">{cfg.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Number of Laps (1 to 10, or up to 25 on Mad Max) */}
              {(() => {
                const maxLapsForMode = getMaxLapsForDifficulty(hud.difficulty);
                return (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-medium text-slate-300">
                        Race Laps{' '}
                        {hud.difficulty === 'mad_max' && (
                          <span className="text-[10px] text-rose-300 font-mono-num">
                            (up to 25)
                          </span>
                        )}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-white">
                        {hud.totalLaps} {hud.totalLaps === 1 ? 'Lap' : 'Laps'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => engineRef.current?.setTotalLaps(hud.totalLaps - 1)}
                        disabled={hud.totalLaps <= MIN_LAPS}
                        aria-label="Decrease laps"
                        className="p-1.5 bg-white/8 hover:bg-white/16 disabled:opacity-35 rounded-lg text-white cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="range"
                        min={MIN_LAPS}
                        max={maxLapsForMode}
                        step={1}
                        value={hud.totalLaps}
                        onChange={(e) => engineRef.current?.setTotalLaps(Number(e.target.value))}
                        className="flex-1 accent-[#e10600] cursor-pointer"
                        aria-label="Race laps"
                      />
                      <button
                        type="button"
                        onClick={() => engineRef.current?.setTotalLaps(hud.totalLaps + 1)}
                        disabled={hud.totalLaps >= maxLapsForMode}
                        aria-label="Increase laps"
                        className="p-1.5 bg-white/8 hover:bg-white/16 disabled:opacity-35 rounded-lg text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startRace()}
                className="flex-1 flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#e10600] hover:bg-[#c20500] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Qualifying &amp; Race
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 mt-3.5 text-[11px] text-slate-400 font-mono-num">
              <span>W/S Throttle</span>
              <span aria-hidden="true">·</span>
              <span>A/D Steer</span>
              <span aria-hidden="true">·</span>
              <span>Space Handbrake</span>
              <span aria-hidden="true">·</span>
              <span>E DRS</span>
              <span aria-hidden="true">·</span>
              <span>C Cam</span>
            </div>
          </div>
        </div>
      )}

      {/* Qualifying Results Overlay -> Earned Starting Grid */}
      {!webglError && hud.phase === 'quali_results' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md bg-[#0e1118]/95 border border-white/15 rounded-2xl p-6 shadow-2xl">
            {(() => {
              const pEntry = hud.qualifyingResults.find((e) => e.isPlayer);
              const gridPos = pEntry?.position ?? hud.totalCars;
              return (
                <div className="text-center mb-4">
                  <div className="font-mono-num text-xs text-sky-300 mb-1">
                    Qualifying Complete · Starting Grid
                  </div>
                  <h2 className="font-display text-3xl font-extrabold text-white">
                    {gridPos === 1 ? 'P1 Pole Position!' : `Start P${gridPos}`}
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 font-mono-num">
                    Your best:{' '}
                    {pEntry?.lapTimeMs !== null && pEntry?.lapTimeMs !== undefined
                      ? formatRaceTime(pEntry.lapTimeMs)
                      : 'No lap set (back of grid)'}
                  </p>
                </div>
              );
            })()}

            <div className="divide-y divide-white/10 border-y border-white/10 mb-5 max-h-56 overflow-y-auto">
              {hud.qualifyingResults.map((entry) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between py-2 px-2 text-sm ${
                    entry.isPlayer ? 'bg-sky-500/15 font-semibold text-white' : 'text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num w-6 text-slate-400">P{entry.position}</span>
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="truncate">{entry.name}</span>
                  </div>
                  <span className="font-mono-num text-xs text-slate-300 shrink-0 ml-2">
                    {entry.lapTimeMs !== null ? formatRaceTime(entry.lapTimeMs) : 'NO TIME'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.launchRaceFromGrid()}
                className="flex-1 flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#e10600] hover:bg-[#c20500] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Race (5 Lights)
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openGarage()}
                className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-200 bg-white/10 hover:bg-white/16 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                Shop
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paused Pit Stop Tyre Selection Modal */}
      {!webglError && hud.phase === 'pitstop' && hud.pitStopMenuOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-[#0e1118]/96 border border-amber-400/50 rounded-2xl p-5 shadow-2xl">
            <div className="text-center mb-4">
              <div className="font-mono-num text-xs font-semibold text-amber-300 mb-1">
                RACE PAUSED · PIT STOP
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white">
                Choose Your Tyres
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Pick a purchased compound to fit and resume the race.
              </p>
            </div>

            <div className="space-y-2">
              {TYRE_CATALOG.map((tyre) => {
                const owned = hud.ownedTyreIds.includes(tyre.id);
                const lifePct = Math.round(100 / tyre.wearMult);
                const spdPct = Math.round((tyre.speedMult - 1) * 100);
                return (
                  <button
                    key={tyre.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => engineRef.current?.confirmPitStopTyre(tyre.id)}
                    className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                      owned
                        ? 'bg-white/6 hover:bg-emerald-500/18 border-white/15 hover:border-emerald-400/60 cursor-pointer'
                        : 'bg-black/35 border-white/8 opacity-45 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full border-2 border-neutral-800 shrink-0 shadow"
                        style={{ backgroundColor: tyre.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white">{tyre.name}</div>
                        <div className="text-[11px] font-mono-num text-slate-400">
                          Life {lifePct}% · Spd {spdPct >= 0 ? `+${spdPct}` : spdPct}% · Off-track {Math.round(tyre.offTrackGrip * 100)}%
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 ${
                        owned ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {owned ? 'Fit & Go' : 'Buy in Shop'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Manual Race Pause Overlay */}
      {!webglError &&
        hud.racePaused &&
        !hud.retirePromptOpen &&
        (hud.phase === 'racing' || hud.phase === 'qualifying' || hud.phase === 'lights') && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-xs bg-[#0e1118]/96 border border-amber-400/45 rounded-2xl p-6 shadow-2xl text-center">
              <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-amber-300 mb-1">
                {hud.phase === 'qualifying' ? 'Qualifying Paused' : 'Race Paused'}
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white mb-2">
                Paused
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Lap {hud.lap}/{hud.totalLaps} · P{hud.phase === 'qualifying' ? hud.qualiPosition : hud.position}/{hud.totalCars} · {DIFFICULTY_CONFIGS[hud.difficulty].label}
              </p>
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer mb-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume Race
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.startRace()}
                  className="px-3 py-2 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/16 rounded-lg transition-colors cursor-pointer"
                >
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.openGarage()}
                  className="px-3 py-2 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/16 rounded-lg transition-colors cursor-pointer"
                >
                  Shop
                </button>
              </div>
            </div>
          </div>
        )}

      {/* 40-Second Inactivity Retire Prompt Modal */}
      {!webglError && hud.retirePromptOpen && (hud.phase === 'racing' || hud.phase === 'qualifying') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm bg-[#0e1118]/96 border border-red-500/55 rounded-2xl p-6 shadow-2xl text-center">
            <div className="font-mono-num text-xs font-semibold uppercase tracking-wider text-red-400 mb-1.5">
              Race Stopped · 40s No Movement
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white mb-2">
              Do you want to retire?
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed mb-5">
              Retiring restarts the game with no money taken or given. Choose{' '}
              <span className="text-white font-semibold">No</span> to continue driving.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.confirmRetire(true)}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-[#e10600] hover:bg-[#c20500] rounded-lg transition-colors cursor-pointer"
              >
                Yes, Retire
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.confirmRetire(false)}
                className="px-4 py-2.5 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                No, Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Race Finish: 1) Driver climbs out, stands & walks off -> 2) 3D Podium Celebration Bar (P1–P3) */}
      {!webglError &&
        hud.phase === 'finished' &&
        hud.position <= 3 &&
        hud.podiumSequence === 'driver_exit' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-14 z-30 flex justify-center px-4">
            <div className="pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0b0f17]/90 border border-amber-400/50 shadow-2xl">
              <Trophy className="w-4 h-4 text-yellow-400 shrink-0" />
              <div className="text-xs font-semibold text-white">
                <span className="text-amber-300 font-mono-num mr-2">P{hud.position}</span>
                {hud.podiumExitStage === 'climbing'
                  ? 'Climbing out of the car…'
                  : hud.podiumExitStage === 'standing'
                  ? 'Standing beside the car!'
                  : 'Heading to the podium celebration…'}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.skipToPodium()}
                className="px-2.5 py-1 text-[11px] font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Go to Podium →
              </button>
            </div>
          </div>
        )}

      {!webglError &&
        hud.phase === 'finished' &&
        hud.position <= 3 &&
        hud.podiumSequence === 'podium' &&
        !showFullResults && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between py-5 px-4">
          <div className="mt-12 px-5 py-2 rounded-xl bg-[#0b0f17]/88 border border-amber-400/55 shadow-xl flex items-center gap-2.5">
            <Trophy
              className={`w-5 h-5 ${
                hud.position === 1
                  ? 'text-yellow-400'
                  : hud.position === 2
                  ? 'text-slate-200'
                  : 'text-amber-500'
              }`}
            />
            <div className="text-center">
              <div className="text-[10px] font-mono-num font-bold tracking-wider uppercase text-amber-300">
                Podium Celebration · Champagne Ceremony
              </div>
              <div className="font-display text-xl font-extrabold text-white leading-tight">
                {hud.position === 1
                  ? 'P1 Champion · Gold Trophy'
                  : hud.position === 2
                  ? 'P2 Runner-Up · Silver Trophy'
                  : 'P3 Podium · Bronze Trophy'}
              </div>
            </div>
          </div>

          <div className="pointer-events-auto w-full max-w-2xl bg-[#0b0f17]/92 border border-amber-400/40 rounded-2xl p-4 shadow-2xl mb-10">
            <div className="grid grid-cols-3 gap-2 mb-3">
              {hud.results.slice(0, 3).map((entry) => (
                <div
                  key={entry.name}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                    entry.isPlayer
                      ? 'bg-amber-400/15 border-amber-400/60 text-white font-bold'
                      : 'bg-black/40 border-white/10 text-slate-200'
                  }`}
                >
                  <span
                    className={`font-mono-num font-extrabold shrink-0 ${
                      entry.position === 1
                        ? 'text-yellow-400'
                        : entry.position === 2
                        ? 'text-slate-200'
                        : 'text-amber-500'
                    }`}
                  >
                    P{entry.position}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="truncate">{entry.name}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {hud.lastPayout && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-num">
                  <span className="text-emerald-400 font-extrabold text-sm">
                    +{formatMoney(hud.lastPayout.totalEarned)}
                  </span>
                  <span className="text-slate-400">
                    Bal {formatMoney(hud.pitFeePaid ? hud.cash : hud.lastPayout.newBalance)}
                  </span>
                  {hud.pitFeeAmount > 0 && hud.pitFeePending && (
                    <span className="text-amber-300 font-semibold">
                      · Pit fee {formatMoney(hud.pitFeeAmount)} ({hud.pitStopsCount}×) in {hud.pitFeeCountdown}s
                    </span>
                  )}
                  {hud.pitFeeAmount > 0 && hud.pitFeePaid && (
                    <span className="text-rose-300 font-semibold">
                      · Pit crew -{formatMoney(hud.pitFeeAmount)} paid
                    </span>
                  )}
                  <span className="text-slate-500 hidden sm:inline">
                    · {WEATHER_CONFIGS[hud.weather].label}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowFullResults(true)}
                  className="px-3 py-2 text-xs font-medium text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Full Results
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFullResults(false);
                    engineRef.current?.startRace();
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#e10600] hover:bg-[#c20500] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Race Again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFullResults(false);
                    handleOpenTrackBuilder();
                  }}
                  className="flex items-center gap-1 px-3 py-2 text-xs font-medium text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  Tracks
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFullResults(false);
                    engineRef.current?.openGarage();
                  }}
                  className="flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Garage
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {!webglError && hud.phase === 'finished' && (hud.position > 3 || showFullResults) && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md bg-[#0e1118]/95 border border-white/15 rounded-2xl p-6 shadow-2xl">
            <div className="text-center mb-4">
              <div className="font-mono-num text-xs text-slate-400 mb-1">
                Checkered Flag · {hud.totalLaps} {hud.totalLaps === 1 ? 'Lap' : 'Laps'} · {DIFFICULTY_CONFIGS[hud.difficulty].label} · {WEATHER_CONFIGS[hud.weather].label}
              </div>
              <h2 className="font-display text-3xl font-extrabold text-white">
                Finished P{hud.position}
              </h2>
              <div className="flex items-center justify-center gap-4 mt-2 text-xs font-mono-num text-slate-300">
                <span>Race {formatRaceTime(hud.totalRaceMs)}</span>
                {hud.bestLapMs !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-sky-300">Best {formatRaceTime(hud.bestLapMs)}</span>
                  </>
                )}
              </div>
            </div>

            {hud.lastPayout && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-500/12 border border-emerald-400/35">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-emerald-200">
                    {hud.lastPayout.position === 1 ? 'Victory Prize Money' : 'Race Prize Money'}
                  </span>
                  <span className="font-mono-num text-lg font-extrabold text-emerald-400">
                    +{formatMoney(hud.lastPayout.totalEarned)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 mt-1 text-[10px] font-mono-num text-slate-300">
                  <span>
                    Base {formatMoney(hud.lastPayout.baseReward)}
                    {hud.lastPayout.winBonus > 0 ? ` · Win +${formatMoney(hud.lastPayout.winBonus)}` : ''}
                    {hud.lastPayout.lapBonus > 0 ? ` · Laps +${formatMoney(hud.lastPayout.lapBonus)}` : ''}
                    {hud.lastPayout.principalBonus > 0
                      ? ` · Principal +${formatMoney(hud.lastPayout.principalBonus)}`
                      : ''}
                    {` · ${hud.lastPayout.difficultyMult}x`}
                  </span>
                  <span className="text-white font-semibold">
                    Bal {formatMoney(hud.pitFeePaid ? hud.cash : hud.lastPayout.newBalance)}
                  </span>
                </div>
                {hud.pitFeeAmount > 0 && (
                  <div
                    className={`mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-mono-num ${
                      hud.pitFeePaid ? 'text-rose-300' : 'text-amber-300'
                    }`}
                  >
                    <span>
                      Pit crew fee ({hud.pitStopsCount} {hud.pitStopsCount === 1 ? 'stop' : 'stops'})
                    </span>
                    <span className="font-bold">
                      {hud.pitFeePaid
                        ? `-${formatMoney(hud.pitFeeAmount)} paid`
                        : `${formatMoney(hud.pitFeeAmount)} due in ${hud.pitFeeCountdown}s`}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="divide-y divide-white/10 border-y border-white/10 mb-5 max-h-48 overflow-y-auto">
              {hud.results.map((entry) => (
                <div
                  key={entry.name}
                  className={`flex items-center justify-between py-2.5 px-2 text-sm ${
                    entry.isPlayer ? 'bg-white/6 font-semibold text-white' : 'text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num w-6 text-slate-400">P{entry.position}</span>
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span>{entry.name}</span>
                  </div>
                  <span className="text-xs font-mono-num text-slate-400">
                    {entry.isPlayer ? 'You' : entry.finished ? 'Finished' : 'Running'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {hud.position <= 3 && (
                <button
                  type="button"
                  onClick={() => setShowFullResults(false)}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trophy className="w-4 h-4" />
                  Back to Podium
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowFullResults(false);
                  engineRef.current?.startRace();
                }}
                className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#e10600] hover:bg-[#c20500] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Race Again
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFullResults(false);
                  handleOpenTrackBuilder();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MapIcon className="w-4 h-4" />
                Tracks
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFullResults(false);
                  engineRef.current?.openGarage();
                }}
                className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                Garage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch Controls for mobile/tablet viewports during active racing/qualifying */}
      {!webglError && (hud.phase === 'racing' || hud.phase === 'qualifying') && (
        <div className="md:hidden pointer-events-none absolute bottom-20 inset-x-4 z-10 flex items-end justify-between">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchControl('left', true)}
              onPointerUp={() => engineRef.current?.setTouchControl('left', false)}
              onPointerLeave={() => engineRef.current?.setTouchControl('left', false)}
              className="w-12 h-12 rounded-xl bg-[#0d1016]/80 border border-white/15 text-white font-display font-bold active:bg-white/20"
            >
              L
            </button>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchControl('right', true)}
              onPointerUp={() => engineRef.current?.setTouchControl('right', false)}
              onPointerLeave={() => engineRef.current?.setTouchControl('right', false)}
              className="w-12 h-12 rounded-xl bg-[#0d1016]/80 border border-white/15 text-white font-display font-bold active:bg-white/20"
            >
              R
            </button>
          </div>
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchControl('handbrake', true)}
              onPointerUp={() => engineRef.current?.setTouchControl('handbrake', false)}
              onPointerLeave={() => engineRef.current?.setTouchControl('handbrake', false)}
              className="px-3 h-12 rounded-xl bg-[#2a220a]/85 border border-amber-400/45 text-amber-200 text-xs font-semibold active:bg-amber-500/30"
            >
              HB
            </button>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchControl('brake', true)}
              onPointerUp={() => engineRef.current?.setTouchControl('brake', false)}
              onPointerLeave={() => engineRef.current?.setTouchControl('brake', false)}
              className="px-4 h-12 rounded-xl bg-[#2a1010]/85 border border-red-400/40 text-red-200 text-xs font-semibold active:bg-red-500/30"
            >
              Brake
            </button>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchControl('throttle', true)}
              onPointerUp={() => engineRef.current?.setTouchControl('throttle', false)}
              onPointerLeave={() => engineRef.current?.setTouchControl('throttle', false)}
              className="px-4 h-12 rounded-xl bg-[#0c2618]/85 border border-emerald-400/40 text-emerald-200 text-xs font-semibold active:bg-emerald-500/30"
            >
              Gas
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      {!webglError && (
        <div
          className="fixed bottom-7 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center"
          style={{
            maxWidth: 'min(920px, 95vw)',
          }}
        >
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className={`flex items-center gap-1 px-3 py-1 text-[11px] font-medium text-slate-300 bg-[#0d1016]/90 border border-white/12 hover:text-white transition-colors whitespace-nowrap cursor-pointer ${
              dockOpen ? 'border-b-0 rounded-t-lg' : 'rounded-lg'
            }`}
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            {dockOpen ? 'Hide Controls' : 'Show Controls'}
          </button>

          {dockOpen && (
          <div className="flex items-center gap-2 px-3 py-2 bg-[#0d1016]/90 border border-white/12 rounded-xl shadow-xl overflow-x-auto">
            <button
              type="button"
              onClick={() => engineRef.current?.toggleDrs()}
              disabled={(hud.phase !== 'racing' && hud.phase !== 'qualifying') || !hud.drsAvailable}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                hud.drsActive
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : hud.drsAvailable
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 hover:bg-emerald-500/30'
                  : 'bg-white/8 text-slate-300'
              }`}
            >
              <Wind className="w-3.5 h-3.5" />
              DRS [E]
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.toggleCamera()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/14 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              {hud.cameraMode === 'chase' ? 'Chase Cam' : 'T-Cam'}
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/14 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5" />}
              {hud.muted ? 'Muted' : 'Audio'}
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              disabled={hud.phase !== 'racing' && hud.phase !== 'qualifying' && hud.phase !== 'lights'}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                hud.racePaused
                  ? 'bg-emerald-400 text-slate-950 font-semibold'
                  : 'text-slate-200 bg-white/8 hover:bg-white/14'
              }`}
            >
              {hud.racePaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
              {hud.racePaused ? 'Resume' : 'Pause'}
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.startRace()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/14 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart
            </button>

            <button
              type="button"
              onClick={() =>
                hud.phase === 'garage'
                  ? engineRef.current?.closeGarage()
                  : engineRef.current?.openGarage()
              }
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hud.phase === 'garage'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-200 bg-white/8 hover:bg-white/14'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              Shop
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTrackMode(hud.trackMode === 'normal' ? 'custom' : 'normal')
              }
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/14 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5" />
              {hud.trackMode === 'custom' ? 'Own Track' : 'Normal'}
            </button>

            <button
              type="button"
              onClick={handleOpenTrackBuilder}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-200 bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-400/25 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Build
            </button>

            <div className="hidden lg:block w-px h-5 bg-white/12 mx-0.5 shrink-0" />

            <span className="hidden lg:inline text-[11px] text-slate-400 font-mono-num whitespace-nowrap pl-1">
              W/S · A/D · Space HB · E DRS · C Cam
            </span>
          </div>
          )}
        </div>
      )}

      {/* Own Track Builder Modal */}
      <TrackBuilderModal
        open={trackBuilderOpen}
        initialPoints={customDraftPoints}
        onClose={() => setTrackBuilderOpen(false)}
        onSave={handleSaveCustomTrack}
      />
      {/* Footer */}
      <footer className="pointer-events-none fixed bottom-1.5 inset-x-0 z-20 text-center text-[11px] font-medium tracking-wide text-slate-300/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
        made by Rishankh .c
      </footer>
    </div>
  );
}
