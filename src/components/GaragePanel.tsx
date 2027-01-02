import { useState } from 'react';
import { Car, Check, CircleDot, Cog, Lock, Minus, Palette, Play, Plus, X } from 'lucide-react';
import {
  ACCENT_PRESETS,
  ACCESSORY_CATALOG,
  CAR_CATALOG,
  DIFFICULTY_CONFIGS,
  ENGINE_CATALOG,
  formatMoney,
  getCombinedCarStats,
  getMaxLapsForDifficulty,
  LIVERY_PRESETS,
  MAD_MAX_UNLOCK_COST,
  MAX_PLAYING_UNLOCK_COST,
  MIN_LAPS,
  PLAYER_CONFIG,
  TEAM_PRINCIPAL_CATALOG,
  TYRE_CATALOG,
  type AccessorySlot,
  type Difficulty,
  type TeamConfig,
  type TyreId,
} from '../game/types';

type GarageTab = 'cars' | 'engines' | 'gear' | 'team';

const ACCESSORY_SECTIONS: { slot: AccessorySlot; title: string }[] = [
  { slot: 'aero', title: 'Aero Wings' },
  { slot: 'brakes', title: 'Brakes & Pit Kit' },
  { slot: 'ers', title: 'Turbo ERS Battery' },
  { slot: 'crash', title: 'Crash Packages' },
];

interface GaragePanelProps {
  team: TeamConfig;
  difficulty: Difficulty;
  totalLaps: number;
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
  initialTab?: GarageTab;
  onTeamChange: (team: TeamConfig) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onLapsChange: (laps: number) => void;
  onSelectCar: (carId: string) => void;
  onSelectEngine: (engineId: string) => void;
  onSelectTyre: (tyreId: TyreId) => void;
  onSelectAccessory: (accessoryId: string) => void;
  onSelectPrincipal: (principalId: string) => void;
  onClose: () => void;
  onStartRace: () => void;
}

const DIFFICULTY_LIST: Difficulty[] = ['rookie', 'pro', 'legend', 'max_playing', 'mad_max'];

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-1.5 text-[10px]">
      <span className="w-7 text-slate-400 font-mono-num">{label}</span>
      <div className="flex-1 h-1.5 bg-white/10 rounded-sm overflow-hidden">
        <div
          className="h-full bg-emerald-400 transition-all duration-200"
          style={{ width: `${Math.max(8, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}

export function GaragePanel({
  team,
  difficulty,
  totalLaps,
  cash,
  ownedCarIds,
  ownedEngineIds,
  equippedCarId,
  equippedEngineId,
  ownedTyreIds,
  activeTyreId,
  ownedAccessoryIds,
  equippedAccessoryIds,
  ownedPrincipalIds,
  equippedPrincipalId,
  maxPlayingUnlocked,
  madMaxUnlocked,
  initialTab = 'cars',
  onTeamChange,
  onDifficultyChange,
  onLapsChange,
  onSelectCar,
  onSelectEngine,
  onSelectTyre,
  onSelectAccessory,
  onSelectPrincipal,
  onClose,
  onStartRace,
}: GaragePanelProps) {
  const [tab, setTab] = useState<GarageTab>(initialTab);
  const diffInfo = DIFFICULTY_CONFIGS[difficulty];
  const maxLaps = getMaxLapsForDifficulty(difficulty);
  const combined = getCombinedCarStats(
    equippedCarId,
    equippedEngineId,
    activeTyreId,
    equippedAccessoryIds,
    equippedPrincipalId
  );
  const currentCar = combined.car;
  const currentEngine = combined.engine;
  const currentMaxKmh = Math.round(
    (combined.topSpeed + combined.drsBonus) * PLAYER_CONFIG.speedToKmh
  );

  return (
    <aside
      className="fixed top-16 right-4 bottom-20 z-30 w-[356px] max-w-[calc(100vw-2rem)] flex flex-col bg-[#0d1016]/95 border border-white/14 rounded-2xl shadow-2xl overflow-hidden"
      aria-label="Garage and Dealership"
    >
      {/* Header with Balance */}
      <div className="px-4 py-3.5 border-b border-white/10 bg-black/25">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-white leading-tight">
              Garage &amp; Shop
            </h2>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {currentCar.name} · {currentEngine.name} · {currentMaxKmh} km/h
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <div className="text-[10px] text-slate-400 leading-none">Cash</div>
              <div className="font-mono-num text-sm font-bold text-emerald-400 mt-0.5">
                {formatMoney(cash)}
              </div>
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
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-4 gap-1 p-1 mt-3 bg-black/50 border border-white/10 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('cars')}
            className={`flex items-center justify-center gap-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'cars' ? 'bg-[#e10600] text-white' : 'text-slate-400 hover:text-white hover:bg-white/8'
            }`}
          >
            <Car className="w-3.5 h-3.5 shrink-0" />
            Cars
          </button>
          <button
            type="button"
            onClick={() => setTab('engines')}
            className={`flex items-center justify-center gap-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'engines' ? 'bg-[#e10600] text-white' : 'text-slate-400 hover:text-white hover:bg-white/8'
            }`}
          >
            <Cog className="w-3.5 h-3.5 shrink-0" />
            Engines
          </button>
          <button
            type="button"
            onClick={() => setTab('gear')}
            className={`flex items-center justify-center gap-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'gear' ? 'bg-[#e10600] text-white' : 'text-slate-400 hover:text-white hover:bg-white/8'
            }`}
          >
            <CircleDot className="w-3.5 h-3.5 shrink-0" />
            Gear
          </button>
          <button
            type="button"
            onClick={() => setTab('team')}
            className={`flex items-center justify-center gap-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'team' ? 'bg-[#e10600] text-white' : 'text-slate-400 hover:text-white hover:bg-white/8'
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" />
            Team
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        {tab === 'cars' && (
          <>
            {CAR_CATALOG.map((car) => {
              const owned = ownedCarIds.includes(car.id);
              const equipped = equippedCarId === car.id;
              const canAfford = cash >= car.price;
              const topKmh = Math.round(
                (car.topSpeed + currentEngine.speedBonus + car.drsBonus + currentEngine.drsBonusAdd) *
                  PLAYER_CONFIG.speedToKmh
              );
              return (
                <div
                  key={car.id}
                  className={`p-3 rounded-xl border transition-colors ${
                    equipped
                      ? 'bg-emerald-500/12 border-emerald-400/60'
                      : 'bg-white/4 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-7 rounded-sm shrink-0 border border-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${car.defaultPrimary} 55%, ${car.defaultAccent} 55%)`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num text-[10px] text-slate-400">
                            T{car.tier}
                          </span>
                          <span className="text-xs font-bold text-white truncate">{car.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-num">
                          {car.classLabel} · {topKmh} km/h DRS
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={equipped || (!owned && !canAfford)}
                      onClick={() => onSelectCar(car.id)}
                      className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        equipped
                          ? 'bg-emerald-500 text-slate-950'
                          : owned
                          ? 'bg-white/14 hover:bg-white/24 text-white'
                          : canAfford
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-white/8 text-slate-500'
                      }`}
                    >
                      {equipped ? (
                        <span className="flex items-center gap-1">
                          <Check className="w-3 h-3" /> Active
                        </span>
                      ) : owned ? (
                        'Select'
                      ) : (
                        formatMoney(car.price)
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                    <StatBar label="SPD" value={car.stats.speed} />
                    <StatBar label="ACC" value={car.stats.accel} />
                    <StatBar label="HND" value={car.stats.handling} />
                    <StatBar label="GRP" value={car.stats.grip} />
                  </div>
                </div>
              );
            })}
          </>
        )}

        {tab === 'engines' && (
          <>
            {ENGINE_CATALOG.map((eng) => {
              const owned = ownedEngineIds.includes(eng.id);
              const equipped = equippedEngineId === eng.id;
              const canAfford = cash >= eng.price;
              const accelPct = Math.round((eng.accelMult - 1) * 100);
              return (
                <div
                  key={eng.id}
                  className={`p-3 rounded-xl border transition-colors ${
                    equipped
                      ? 'bg-sky-500/12 border-sky-400/60'
                      : 'bg-white/4 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-white">{eng.name}</span>
                        {eng.madMaxCapable && (
                          <span className="text-[9px] font-mono-num font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-400/50">
                            Mad Max Ready
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{eng.note}</div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-2 text-[10px] font-mono-num text-emerald-300">
                        <span>+{Math.round(eng.speedBonus * PLAYER_CONFIG.speedToKmh)} km/h</span>
                        <span className="text-slate-600">·</span>
                        <span>+{accelPct}% accel</span>
                        {eng.drsBonusAdd > 0 && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span className="text-sky-300">
                              +{Math.round(eng.drsBonusAdd * PLAYER_CONFIG.speedToKmh)} DRS
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={equipped || (!owned && !canAfford)}
                      onClick={() => onSelectEngine(eng.id)}
                      className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        equipped
                          ? 'bg-sky-400 text-slate-950'
                          : owned
                          ? 'bg-white/14 hover:bg-white/24 text-white'
                          : canAfford
                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                          : 'bg-white/8 text-slate-500'
                      }`}
                    >
                      {equipped ? (
                        <span className="flex items-center gap-1">
                          <Check className="w-3 h-3" /> In Use
                        </span>
                      ) : owned ? (
                        'Install'
                      ) : (
                        formatMoney(eng.price)
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {tab === 'gear' && (
          <div className="space-y-4">
            {/* Tyre Compounds */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Tyre Compounds
              </div>
              {TYRE_CATALOG.map((tyre) => {
                const owned = ownedTyreIds.includes(tyre.id);
                const active = activeTyreId === tyre.id;
                const canAfford = cash >= tyre.price;
                const lifePct = Math.round(100 / tyre.wearMult);
                const spdPct = Math.round((tyre.speedMult - 1) * 100);
                return (
                  <div
                    key={tyre.id}
                    className={`p-3 rounded-xl border transition-colors ${
                      active
                        ? 'bg-emerald-500/12 border-emerald-400/60'
                        : 'bg-white/4 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="w-4 h-4 rounded-full border-2 border-neutral-800 shrink-0 mt-0.5 shadow"
                          style={{ backgroundColor: tyre.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white">{tyre.name}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {tyre.description}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5 text-[10px] font-mono-num text-emerald-300">
                            <span>Life {lifePct}%</span>
                            <span className="text-slate-600">·</span>
                            <span>
                              Spd {spdPct >= 0 ? `+${spdPct}` : spdPct}%
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="text-sky-300">
                              Off-track {Math.round(tyre.offTrackGrip * 100)}%
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={active || (!owned && !canAfford)}
                        onClick={() => onSelectTyre(tyre.id)}
                        className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                          active
                            ? 'bg-emerald-500 text-slate-950'
                            : owned
                            ? 'bg-white/14 hover:bg-white/24 text-white'
                            : canAfford
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                            : 'bg-white/8 text-slate-500'
                        }`}
                      >
                        {active ? (
                          <span className="flex items-center gap-1">
                            <Check className="w-3 h-3" /> Active
                          </span>
                        ) : owned ? (
                          'Select'
                        ) : (
                          formatMoney(tyre.price)
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Accessories grouped by slot */}
            {ACCESSORY_SECTIONS.map((section) => {
              const items = ACCESSORY_CATALOG.filter((a) => a.slot === section.slot);
              return (
                <div key={section.slot} className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {section.title}
                  </div>
                  {items.map((acc) => {
                    const owned = ownedAccessoryIds.includes(acc.id);
                    const equipped = equippedAccessoryIds[section.slot] === acc.id;
                    const canAfford = cash >= acc.price;
                    return (
                      <div
                        key={acc.id}
                        className={`p-3 rounded-xl border transition-colors ${
                          equipped
                            ? 'bg-sky-500/12 border-sky-400/60'
                            : 'bg-white/4 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white">{acc.name}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5">{acc.summary}</div>
                          </div>
                          <button
                            type="button"
                            disabled={equipped || (!owned && !canAfford)}
                            onClick={() => onSelectAccessory(acc.id)}
                            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                              equipped
                                ? 'bg-sky-400 text-slate-950'
                                : owned
                                ? 'bg-white/14 hover:bg-white/24 text-white'
                                : canAfford
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                : 'bg-white/8 text-slate-500'
                            }`}
                          >
                            {equipped ? (
                              <span className="flex items-center gap-1">
                                <Check className="w-3 h-3" /> In Use
                              </span>
                            ) : owned ? (
                              'Equip'
                            ) : (
                              formatMoney(acc.price)
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'team' && (
          <div className="space-y-4 pt-1">
            {/* 11 Purchasable Team Principals */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Team Principals ({TEAM_PRINCIPAL_CATALOG.length})
                </span>
                <span className="text-[10px] font-mono-num text-emerald-300 truncate max-w-[165px]">
                  Active: {combined.principal.name}
                </span>
              </div>
              <div className="space-y-2">
                {TEAM_PRINCIPAL_CATALOG.map((tp) => {
                  const owned = ownedPrincipalIds.includes(tp.id);
                  const active = equippedPrincipalId === tp.id;
                  const canAfford = cash >= tp.price;
                  const initials = tp.name
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2);
                  return (
                    <div
                      key={tp.id}
                      className={`p-2.5 rounded-xl border transition-colors ${
                        active
                          ? 'bg-amber-400/14 border-amber-400/65'
                          : 'bg-white/4 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold text-slate-950 shrink-0 border border-white/25"
                            style={{ backgroundColor: tp.accentColor }}
                          >
                            {initials}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-white truncate">{tp.name}</span>
                              <span className="text-[10px] text-slate-400 truncate">· {tp.role}</span>
                            </div>
                            <div className="text-[10px] font-mono-num text-emerald-300 mt-0.5 truncate">
                              {tp.summary}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={active || (!owned && !canAfford)}
                          onClick={() => onSelectPrincipal(tp.id)}
                          className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                            active
                              ? 'bg-amber-400 text-slate-950'
                              : owned
                              ? 'bg-white/14 hover:bg-white/24 text-white'
                              : canAfford
                              ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                              : 'bg-white/8 text-slate-500'
                          }`}
                        >
                          {active ? (
                            <span className="flex items-center gap-1">
                              <Check className="w-3 h-3" /> Active
                            </span>
                          ) : owned ? (
                            'Select'
                          ) : (
                            formatMoney(tp.price)
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-white/10" />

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
                Difficulty Level (higher = bigger prize cash)
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-black/45 border border-white/10 rounded-lg">
                {DIFFICULTY_LIST.map((lvl) => {
                  const active = difficulty === lvl;
                  const isMaxPlay = lvl === 'max_playing';
                  const isMadMax = lvl === 'mad_max';
                  const cost = isMadMax ? MAD_MAX_UNLOCK_COST : MAX_PLAYING_UNLOCK_COST;
                  const locked =
                    (isMaxPlay && !maxPlayingUnlocked) || (isMadMax && !madMaxUnlocked);
                  const canUnlock = cash >= cost;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onDifficultyChange(lvl)}
                      className={`flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        isMadMax ? 'col-span-2' : ''
                      } ${
                        active
                          ? isMadMax
                            ? 'bg-gradient-to-r from-red-700 via-rose-600 to-amber-500 text-white shadow'
                            : isMaxPlay
                            ? 'bg-gradient-to-r from-[#e10600] to-amber-500 text-white'
                            : 'bg-[#e10600] text-white'
                          : locked
                          ? canUnlock
                            ? isMadMax
                              ? 'bg-rose-500/20 text-rose-200 border border-rose-400/50 hover:bg-rose-500/30'
                              : 'bg-amber-400/18 text-amber-300 border border-amber-400/45 hover:bg-amber-400/28'
                            : 'bg-black/30 text-slate-500 hover:bg-white/6'
                          : 'text-slate-400 hover:text-white hover:bg-white/8'
                      }`}
                    >
                      {locked && <Lock className="w-3 h-3 shrink-0" />}
                      <span>{DIFFICULTY_CONFIGS[lvl].label}</span>
                      {locked && (
                        <span className="font-mono-num text-[10px] opacity-90">
                          {formatMoney(cost)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                {diffInfo.description}
              </p>
            </div>

            {/* Race Distance: 1 to 10 (up to 25 on Mad Max) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-300">
                  Race Laps{' '}
                  {difficulty === 'mad_max' && (
                    <span className="text-[10px] text-rose-300 font-mono-num">(up to 25)</span>
                  )}
                </span>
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
                  max={maxLaps}
                  step={1}
                  value={totalLaps}
                  onChange={(e) => onLapsChange(Number(e.target.value))}
                  className="flex-1 accent-[#e10600] cursor-pointer"
                  aria-label="Number of laps"
                />
                <button
                  type="button"
                  onClick={() => onLapsChange(totalLaps + 1)}
                  disabled={totalLaps >= maxLaps}
                  aria-label="Increase laps"
                  className="p-1.5 bg-white/8 hover:bg-white/16 disabled:opacity-35 rounded-lg text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-t border-white/10 bg-black/30">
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
