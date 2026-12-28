import { useEffect, useMemo, useRef, useState } from 'react';
import { Flag, RotateCcw, Trash2, Undo2, X } from 'lucide-react';
import {
  CUSTOM_TRACK_PRESETS,
  MAX_CUSTOM_WAYPOINTS,
  MIN_CUSTOM_WAYPOINTS,
  type TrackWaypoint,
} from '../game/types';

interface TrackBuilderModalProps {
  open: boolean;
  initialPoints: TrackWaypoint[];
  onClose: () => void;
  onSave: (points: TrackWaypoint[]) => void;
}

const SVG_W = 600;
const SVG_H = 440;
const WORLD_CENTER_X = 120;
const WORLD_CENTER_Z = 50;
const PX_PER_M = 0.92;
const GRID_STEP = 50;

function toSvgX(wx: number): number {
  return SVG_W / 2 - (wx - WORLD_CENTER_X) * PX_PER_M;
}

function toSvgY(wz: number): number {
  return SVG_H / 2 - (wz - WORLD_CENTER_Z) * PX_PER_M;
}

function toWorld(clientX: number, clientY: number, svg: SVGSVGElement): TrackWaypoint {
  const rect = svg.getBoundingClientRect();
  const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * SVG_W;
  const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * SVG_H;
  const wx = WORLD_CENTER_X - (sx - SVG_W / 2) / PX_PER_M;
  const wz = WORLD_CENTER_Z - (sy - SVG_H / 2) / PX_PER_M;
  const clampedX = Math.max(-190, Math.min(430, Math.round(wx)));
  const clampedZ = Math.max(-180, Math.min(280, Math.round(wz)));
  return { x: clampedX, z: clampedZ };
}

/** Closed centripetal-style Catmull-Rom sampling for smooth preview matching 3D circuit */
function sampleClosedCatmullRom(points: TrackWaypoint[], samplesPerSeg = 18): TrackWaypoint[] {
  const n = points.length;
  if (n < 3) return points;
  const out: TrackWaypoint[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * t +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      out.push({ x, z });
    }
  }
  return out;
}

function estimateTrackMetrics(samples: TrackWaypoint[]) {
  const n = samples.length;
  if (n < 4) {
    return { lengthM: 0, drsStart: -1, drsEnd: -1 };
  }

  let lengthM = 0;
  for (let i = 0; i < n; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    lengthM += Math.hypot(b.x - a.x, b.z - a.z);
  }

  // Approximate longest straight segment away from the start/finish area
  const angles: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    angles.push(Math.atan2(b.x - a.x, b.z - a.z));
  }

  let bestStart = -1;
  let bestLen = 0;
  const win = Math.max(4, Math.floor(n * 0.14));
  for (let i = Math.floor(n * 0.15); i < Math.floor(n * 0.85) - win; i++) {
    let maxTurn = 0;
    const base = angles[i];
    for (let k = 1; k < win; k++) {
      let diff = angles[i + k] - base;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      maxTurn = Math.max(maxTurn, Math.abs(diff));
    }
    const score = Math.max(0, 0.7 - maxTurn);
    if (score > bestLen) {
      bestLen = score;
      bestStart = i;
    }
  }

  return {
    lengthM: Math.round(lengthM * 3.1),
    drsStart: bestStart >= 0 ? bestStart : -1,
    drsEnd: bestStart >= 0 ? Math.min(n - 1, bestStart + win) : -1,
  };
}

export function TrackBuilderModal({
  open,
  initialPoints,
  onClose,
  onSave,
}: TrackBuilderModalProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [points, setPoints] = useState<TrackWaypoint[]>(initialPoints);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setPoints(initialPoints.map((p) => ({ ...p })));
      setDraggingIdx(null);
    }
  }, [open, initialPoints]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const preview = useMemo(() => {
    const samples = sampleClosedCatmullRom(points, 16);
    const { lengthM, drsStart, drsEnd } = estimateTrackMetrics(samples);

    let pathD = '';
    if (samples.length >= 3) {
      pathD =
        samples
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toSvgX(p.x).toFixed(1)} ${toSvgY(p.z).toFixed(1)}`)
          .join(' ') + ' Z';
    } else if (samples.length === 2) {
      pathD = `M ${toSvgX(samples[0].x).toFixed(1)} ${toSvgY(samples[0].z).toFixed(1)} L ${toSvgX(samples[1].x).toFixed(1)} ${toSvgY(samples[1].z).toFixed(1)}`;
    }

    let drsPathD = '';
    if (drsStart >= 0 && drsEnd > drsStart) {
      const seg = samples.slice(drsStart, drsEnd + 1);
      if (seg.length > 1) {
        drsPathD = seg
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toSvgX(p.x).toFixed(1)} ${toSvgY(p.z).toFixed(1)}`)
          .join(' ');
      }
    }

    let startArrow = null as { x: number; y: number; deg: number; pitX: number; pitY: number } | null;
    if (points.length >= 2) {
      const p0 = points[0];
      const p1 = points[1];
      const sx = toSvgX(p0.x);
      const sy = toSvgY(p0.z);
      const nx = toSvgX(p1.x);
      const ny = toSvgY(p1.z);
      const dx = nx - sx;
      const dy = ny - sy;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
        // Driver's right is +90 deg clockwise in SVG screen space when heading along (dx, dy)
        const rx = -dy / dist;
        const ry = dx / dist;
        startArrow = {
          x: sx,
          y: sy,
          deg,
          pitX: sx + rx * (18 * PX_PER_M) + (dx / dist) * (20 * PX_PER_M),
          pitY: sy + ry * (18 * PX_PER_M) + (dy / dist) * (20 * PX_PER_M),
        };
      }
    }

    return { pathD, drsPathD, lengthM, startArrow };
  }, [points]);

  if (!open) return null;

  const canSave = points.length >= MIN_CUSTOM_WAYPOINTS;

  const gridLinesX: number[] = [];
  for (let wx = -200; wx <= 450; wx += GRID_STEP) {
    gridLinesX.push(wx);
  }
  const gridLinesZ: number[] = [];
  for (let wz = -200; wz <= 300; wz += GRID_STEP) {
    gridLinesZ.push(wz);
  }

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (!svgRef.current) return;
    if (points.length >= MAX_CUSTOM_WAYPOINTS) return;
    const wp = toWorld(e.clientX, e.clientY, svgRef.current);
    setPoints((prev) => [...prev, wp]);
  };

  const handlePointPointerDown = (idx: number, e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    setDraggingIdx(idx);
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null || !svgRef.current) return;
    const wp = toWorld(e.clientX, e.clientY, svgRef.current);
    setPoints((prev) => {
      const next = prev.slice();
      next[draggingIdx] = wp;
      return next;
    });
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx !== null) {
      if (svgRef.current?.hasPointerCapture(e.pointerId)) {
        svgRef.current.releasePointerCapture(e.pointerId);
      }
      setDraggingIdx(null);
    }
  };

  const handleRemovePoint = (idx: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPoints((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="track-builder-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex flex-col w-full max-w-3xl max-h-[94vh] bg-[#0e1118] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div>
            <h2 id="track-builder-title" className="font-display text-lg font-bold text-white">
              Own Track Builder
            </h2>
            <p className="text-xs text-slate-400">
              Click grid to add corners · Drag points to reshape · Right-click a point to delete
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close track builder"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Presets & Quick Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-black/35 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400 mr-1">Presets</span>
            {CUSTOM_TRACK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPoints(preset.points.map((p) => ({ ...p })))}
                className="px-2.5 py-1 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/16 border border-white/10 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPoints((prev) => prev.slice(0, -1))}
              disabled={points.length === 0}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/16 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => setPoints([])}
              disabled={points.length === 0}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-300 bg-red-500/12 hover:bg-red-500/22 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
            <button
              type="button"
              onClick={() => setPoints(initialPoints.map((p) => ({ ...p })))}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 bg-white/8 hover:bg-white/16 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revert
            </button>
          </div>
        </div>

        {/* Interactive Blueprint SVG */}
        <div className="relative flex-1 min-h-[280px] bg-[#0a1210] p-3 flex items-center justify-center overflow-hidden">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            className={`w-full h-full max-h-[54vh] select-none touch-none rounded-xl border border-white/12 bg-[#0b1311] ${
              draggingIdx !== null ? 'cursor-grabbing' : 'cursor-crosshair'
            }`}
          >
            {/* Subtle blueprint grid */}
            <g opacity="0.2">
              {gridLinesX.map((wx) => (
                <line
                  key={`x-${wx}`}
                  x1={toSvgX(wx)}
                  y1={0}
                  x2={toSvgX(wx)}
                  y2={SVG_H}
                  stroke={wx === 0 ? '#64748b' : '#334155'}
                  strokeWidth={wx === 0 ? 1.2 : 0.7}
                />
              ))}
              {gridLinesZ.map((wz) => (
                <line
                  key={`z-${wz}`}
                  x1={0}
                  y1={toSvgY(wz)}
                  x2={SVG_W}
                  y2={toSvgY(wz)}
                  stroke={wz === 0 ? '#64748b' : '#334155'}
                  strokeWidth={wz === 0 ? 1.2 : 0.7}
                />
              ))}
            </g>

            {/* Closed Track Road Preview */}
            {preview.pathD && (
              <>
                <path
                  d={preview.pathD}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeOpacity="0.16"
                  strokeWidth={22}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <path
                  d={preview.pathD}
                  fill="none"
                  stroke="#2b3340"
                  strokeWidth={17}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <path
                  d={preview.pathD}
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth={1.6}
                  strokeDasharray="6 6"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Estimated DRS Straight Preview */}
            {preview.drsPathD && (
              <path
                d={preview.drsPathD}
                fill="none"
                stroke="#10b981"
                strokeWidth={5}
                strokeLinecap="round"
              />
            )}

            {/* Start Direction Arrow & Pit Box Preview */}
            {preview.startArrow && (
              <g pointerEvents="none">
                <rect
                  x={preview.startArrow.pitX - 4}
                  y={preview.startArrow.pitY - 7}
                  width={8}
                  height={14}
                  fill="#facc15"
                  fillOpacity={0.9}
                  stroke="#0f172a"
                  strokeWidth={1}
                  transform={`rotate(${preview.startArrow.deg + 90} ${preview.startArrow.pitX} ${preview.startArrow.pitY})`}
                />
                <g transform={`translate(${preview.startArrow.x} ${preview.startArrow.y}) rotate(${preview.startArrow.deg})`}>
                  <polygon points="18,0 6,-6 6,6" fill="#f8fafc" stroke="#0f172a" strokeWidth={1} />
                </g>
              </g>
            )}

            {/* Control Polygon Guide */}
            {points.length >= 2 && (
              <polygon
                points={points.map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.z).toFixed(1)}`).join(' ')}
                fill="none"
                stroke="#38bdf8"
                strokeOpacity="0.28"
                strokeWidth={1}
                strokeDasharray="3 4"
                pointerEvents="none"
              />
            )}

            {/* Draggable Waypoint Handles */}
            {points.map((pt, idx) => {
              const cx = toSvgX(pt.x);
              const cy = toSvgY(pt.z);
              const isStart = idx === 0;
              return (
                <g
                  key={idx}
                  onPointerDown={(e) => handlePointPointerDown(idx, e)}
                  onContextMenu={(e) => handleRemovePoint(idx, e)}
                  className="cursor-grab active:cursor-grabbing"
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isStart ? 11 : 9}
                    fill={isStart ? '#e10600' : '#0f172a'}
                    stroke={isStart ? '#ffffff' : '#38bdf8'}
                    strokeWidth={2}
                  />
                  <text
                    x={cx}
                    y={cy + 3.5}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#f8fafc"
                    className="pointer-events-none font-mono-num"
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}

            {/* Empty State Hint */}
            {points.length === 0 && (
              <text
                x={SVG_W / 2}
                y={SVG_H / 2}
                textAnchor="middle"
                fill="#64748b"
                fontSize="14"
                className="pointer-events-none"
              >
                Click anywhere on the grid to place corner #1 (Start/Finish)
              </text>
            )}
          </svg>
        </div>

        {/* Footer Telemetry & Save */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-white/10 bg-[#0b0e13]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-slate-300">
            <span>
              {points.length} / {MAX_CUSTOM_WAYPOINTS} corners
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>
              {preview.lengthM > 0 ? `~${preview.lengthM} m` : '—'}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="text-emerald-400">DRS straight</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="text-amber-400">Pit box</span>
            {!canSave && (
              <>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-amber-300">
                  Add at least {MIN_CUSTOM_WAYPOINTS} corners
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/16 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={() => onSave(points)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#e10600] hover:bg-[#c20500] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              Save &amp; Use Own Track
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
