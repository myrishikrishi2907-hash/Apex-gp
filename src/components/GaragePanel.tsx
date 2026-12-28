import { Minus, Play, Plus, X } from 'lucide-react';
import {
  ACCENT_PRESETS,
  DIFFICULTY_CONFIGS,
  LIVERY_PRESETS,
  MAX_LAPS,
  MIN_LAPS,
  type Difficulty,
  type TeamConfig,
} from '../game/types';

interface GaragePanelProps {
  team: TeamConfig;
  difficulty: Difficulty;
  totalLaps: number;
  onTeamChange: (team: TeamConfig) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onLapsChange: (laps: number) => void;
  onClose: () => void;
  onStartRace: () => void;
}

const DIFFICULTY_LIST: Difficulty[] = ['rookie', 'pro', 'legend'];

export function GaragePanel({
  team,
  difficulty,
  totalLaps,
  onTeamChange,
  onDifficultyChange,
  onLapsChange,
  onClose,
  onStartRace,
}: GaragePanelProps) {
  const diffInfo = DIFFICULTY_CONFIGS[difficulty];

  return (
    <aside
      className="fixed top-20 right-4 bottom-20 z-30 w-[332px] max-w-[calc(100vw-2rem)] flex flex-col bg-[#0d1016]/94 border border-white/14 rounded-2xl shadow-2xl overflow-hidden"
      aria-label="Team Garage"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div>
          <h2 className="font-display text-xl font-bold text-white leading-tight">
            Team Garage
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live preview on your pit box &amp; crew
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close garage"
          className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Team Name & Car Number */}
        <div className="grid grid-cols-[1fr_76px] gap-2.5">
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1.5">
              Team Name
            </span>
            <input
              type="text"
              value={team.name}
              maxLength={24}
              placeholder="Enter team name"
              onChange={(e) => onTeamChange({ ...team, name: e.target.value })}
              className="w-full px-3 py-2 text-sm text-white bg-black/50 border border-white/15 rounded-lg focus:outline-none focus:border-white/50 placeholder:text-slate-500"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-300 mb-1.5">
              Number
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={team.number}
              maxLength={2}
              onChange={(e) =>
                onTeamChange({
                  ...team,
                  number: e.target.value.replace(/[^0-9]/g, '').slice(0, 2),
                })
              }
              className="w-full px-2.5 py-2 text-sm font-mono-num font-bold text-center text-white bg-black/50 border border-white/15 rounded-lg focus:outline-none focus:border-white/50"
            />
          </label>
        </div>

        {/* Primary Livery & Pit Crew Suit Color */}
        <div>
          <span className="block text-xs font-medium text-slate-300 mb-2">
            Car &amp; Pit Crew Livery
          </span>
          <div className="grid grid-cols-4 gap-2">
            {LIVERY_PRESETS.map((preset) => {
              const active = team.primaryColor.toLowerCase() === preset.color.toLowerCase();
              return (
                <button
                  key={preset.color}
                  type="button"
                  onClick={() => onTeamChange({ ...team, primaryColor: preset.color })}
                  className={`flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/14 border-white text-white font-semibold'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full border border-white/25"
                    style={{ backgroundColor: preset.color }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Accent Stripe & Helmet Color */}
        <div>
          <span className="block text-xs font-medium text-slate-300 mb-2">
            Stripe &amp; Helmet Accent
          </span>
          <div className="flex items-center gap-2">
            {ACCENT_PRESETS.map((preset) => {
              const active = team.accentColor.toLowerCase() === preset.color.toLowerCase();
              return (
                <button
                  key={preset.color}
                  type="button"
                  title={preset.label}
                  onClick={() => onTeamChange({ ...team, accentColor: preset.color })}
                  className={`w-8 h-8 rounded-lg border-2 transition-transform cursor-pointer ${
                    active ? 'border-white scale-110' : 'border-white/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: preset.color }}
                  aria-label={`Accent ${preset.label}`}
                />
              );
            })}
          </div>
        </div>

        <div className="h-px bg-white/10" />

        {/* Difficulty Selector */}
        <div>
          <span className="block text-xs font-medium text-slate-300 mb-2">
            Difficulty Level
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-black/45 border border-white/10 rounded-lg">
            {DIFFICULTY_LIST.map((lvl) => {
              const active = difficulty === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onDifficultyChange(lvl)}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#e10600] text-white'
                      : 'text-slate-400 hover:text-white hover:bg-white/8'
                  }`}
                >
                  {DIFFICULTY_CONFIGS[lvl].label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
            {diffInfo.description}
          </p>
        </div>

        {/* Race Distance: 1 to 10 Laps */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-300">Race Laps</span>
            <span className="font-mono-num text-sm font-bold text-white">
              {totalLaps} {totalLaps === 1 ? 'Lap' : 'Laps'}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onLapsChange(totalLaps - 1)}
              disabled={totalLaps <= MIN_LAPS}
              aria-label="Decrease laps"
              className="p-1.5 bg-white/8 hover:bg-white/16 disabled:opacity-35 rounded-lg text-white cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={MIN_LAPS}
              max={MAX_LAPS}
              step={1}
              value={totalLaps}
              onChange={(e) => onLapsChange(Number(e.target.value))}
              className="flex-1 accent-[#e10600] cursor-pointer"
              aria-label="Number of laps"
            />
            <button
              type="button"
              onClick={() => onLapsChange(totalLaps + 1)}
              disabled={totalLaps >= MAX_LAPS}
              aria-label="Increase laps"
              className="p-1.5 bg-white/8 hover:bg-white/16 disabled:opacity-35 rounded-lg text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 px-5 py-3.5 border-t border-white/10 bg-black/30">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/16 rounded-lg transition-colors cursor-pointer"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onStartRace}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-[#e10600] hover:bg-[#c20500] rounded-lg transition-colors cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Start Race
        </button>
      </div>
    </aside>
  );
}
