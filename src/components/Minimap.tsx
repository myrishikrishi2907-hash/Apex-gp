import { useMemo } from 'react';
import type { MinimapCar, TrackMeta } from '../game/types';

interface MinimapProps {
  outline: { x: number; z: number }[];
  meta: TrackMeta | null;
  cars: MinimapCar[];
}

const PAD = 22;
const VIEW_W = 148;
const VIEW_H = 148;

export function Minimap({ outline, meta, cars }: MinimapProps) {
  const { pathD, drsPathD, mapX, mapY, startPt, pitPt } = useMemo(() => {
    if (outline.length === 0) {
      return {
        pathD: '',
        drsPathD: '',
        mapX: () => 0,
        mapY: () => 0,
        startPt: { x: 0, y: 0 },
        pitPt: { x: 0, y: 0 },
      };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const p of outline) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    if (meta) {
      minX = Math.min(minX, meta.pitBoxX - 10);
      maxX = Math.max(maxX, meta.pitBoxX + 10);
      minZ = Math.min(minZ, meta.pitBoxZ - 10);
      maxZ = Math.max(maxZ, meta.pitBoxZ + 10);
    }

    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((VIEW_W - PAD * 2) / spanX, (VIEW_H - PAD * 2) / spanZ);
    const offsetX = (VIEW_W - spanX * scale) / 2;
    const offsetY = (VIEW_H - spanZ * scale) / 2;

    const toX = (x: number) => VIEW_W - (offsetX + (x - minX) * scale);
    const toY = (z: number) => VIEW_H - (offsetY + (z - minZ) * scale);

    const d =
      outline
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.x).toFixed(1)} ${toY(p.z).toFixed(1)}`)
        .join(' ') + ' Z';

    const drsStart = meta?.drsStartT ?? 0.36;
    const drsEnd = meta?.drsEndT ?? 0.56;
    const drsPts = outline.filter((_, idx) => {
      const t = idx / Math.max(1, outline.length - 1);
      return t >= drsStart && t <= drsEnd;
    });
    const drsD =
      drsPts.length > 1
        ? drsPts
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.x).toFixed(1)} ${toY(p.z).toFixed(1)}`)
            .join(' ')
        : '';

    return {
      pathD: d,
      drsPathD: drsD,
      mapX: toX,
      mapY: toY,
      startPt: { x: toX(meta?.startLineX ?? 0), y: toY(meta?.startLineZ ?? 12) },
      pitPt: { x: toX(meta?.pitBoxX ?? -18), y: toY(meta?.pitBoxZ ?? 20) },
    };
  }, [outline, meta]);

  return (
    <div
      className="bg-[#0d1016]/86 border border-white/12 rounded-xl p-2 shadow-lg"
      aria-label="Track minimap"
    >
      <svg width={VIEW_W} height={VIEW_H} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="block">
        {pathD && (
          <>
            <path d={pathD} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={8} strokeLinejoin="round" />
            <path d={pathD} fill="none" stroke="#94a3b8" strokeWidth={2.5} strokeLinejoin="round" />
          </>
        )}
        {drsPathD && (
          <path d={drsPathD} fill="none" stroke="#10b981" strokeWidth={4} strokeLinecap="round" />
        )}
        {/* Pit box marker */}
        <rect
          x={pitPt.x - 3.5}
          y={pitPt.y - 5.5}
          width={7}
          height={11}
          fill="#facc15"
          stroke="#0f172a"
          strokeWidth={1}
        />
        {/* Start/finish marker */}
        <circle cx={startPt.x} cy={startPt.y} r={3.5} fill="#f8fafc" stroke="#0f172a" strokeWidth={1} />
        {/* Rival dots */}
        {cars
          .filter((c) => !c.isPlayer)
          .map((c) => (
            <g key={c.id}>
              {c.inPit && (
                <circle
                  cx={mapX(c.x)}
                  cy={mapY(c.z)}
                  r={7.2}
                  fill="none"
                  stroke="#facc15"
                  strokeWidth={1.6}
                  strokeDasharray="2.5 2"
                />
              )}
              <circle
                cx={mapX(c.x)}
                cy={mapY(c.z)}
                r={4}
                fill={c.color}
                stroke={c.inPit ? '#facc15' : '#0f172a'}
                strokeWidth={c.inPit ? 1.8 : 1.2}
              />
            </g>
          ))}
        {/* Player dot */}
        {cars
          .filter((c) => c.isPlayer)
          .map((c) => (
            <circle
              key={c.id}
              cx={mapX(c.x)}
              cy={mapY(c.z)}
              r={5.2}
              fill={c.color}
              stroke="#ffffff"
              strokeWidth={1.8}
            />
          ))}
      </svg>
      <div className="flex items-center justify-between px-1 pt-0.5 text-[10px] text-slate-400 font-mono-num">
        <span>{meta?.isCustom ? 'Own' : 'Normal'}</span>
        <span aria-hidden="true">·</span>
        <span className="text-emerald-400">DRS</span>
        <span aria-hidden="true">·</span>
        <span className="text-amber-400">Pit</span>
      </div>
    </div>
  );
}
