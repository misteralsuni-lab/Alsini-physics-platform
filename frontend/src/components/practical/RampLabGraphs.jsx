import React, { useMemo } from 'react';
import ScannableMarkdown from '../lesson/ScannableMarkdown';
import { roundTo } from '../../lib/rampLabPhysics';

const SVG_W = 540;
const SVG_H = 232;
const PAD = { left: 50, right: 20, top: 18, bottom: 34 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function scaleX(t, tMax) {
  return PAD.left + (Math.min(tMax, Math.max(0, t)) / tMax) * PLOT_W;
}

function scaleY(y, yMax) {
  return PAD.top + PLOT_H - (Math.min(yMax, Math.max(0, y)) / yMax) * PLOT_H;
}

/**
 * Synchronized live Distance-Time (d-t) and Velocity-Time (v-t) SVG graph panel.
 * Shows plotted points, best-fit curve or straight line, gradient callout,
 * and shaded triangle area (Area = 1/2 * b * h = s) on v-t.
 */
export default function RampLabGraphs({
  activeGraph = 'd-t',
  onSelectGraph,
  telemetry = [],
  currentMotion,
  idealRun,
  trackDistanceM = 0.8,
  acceleration = 0.9,
}) {
  const isVT = activeGraph === 'v-t';
  const tMax = Math.max(1.0, Math.ceil((idealRun?.totalTimeS || 1.5) * 4) / 4);
  const yMax = isVT
    ? Math.max(1.2, Math.ceil((idealRun?.finalSpeedMs || 1.5) * 2) / 2)
    : Math.max(0.6, Math.ceil(trackDistanceM * 5) / 5);

  const currentT = currentMotion?.t ?? 0;
  const currentY = isVT ? currentMotion?.v ?? 0 : currentMotion?.s ?? 0;

  // Visible portion of the curve up to current elapsed time
  const activePoints = useMemo(() => {
    if (!Array.isArray(telemetry) || telemetry.length === 0) return [];
    const filtered = telemetry.filter((pt) => pt.t <= currentT + 1e-4);
    if (filtered.length === 0) return [telemetry[0]];
    return filtered;
  }, [telemetry, currentT]);

  // Plotted sparse sample points (every 8th step = 6 clear plotted exam points)
  const plottedMarkers = useMemo(() => {
    if (!Array.isArray(telemetry) || telemetry.length === 0) return [];
    return telemetry.filter((_, idx) => idx % 8 === 0 && telemetry[idx].t <= currentT + 1e-4);
  }, [telemetry, currentT]);

  const fullPath = useMemo(() => {
    if (!Array.isArray(telemetry) || telemetry.length === 0) return '';
    return telemetry
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${scaleX(pt.t, tMax).toFixed(1)} ${scaleY(isVT ? pt.v : pt.s, yMax).toFixed(1)}`
      )
      .join(' ');
  }, [telemetry, isVT, tMax, yMax]);

  const livePath = useMemo(() => {
    if (activePoints.length === 0) return '';
    return activePoints
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${scaleX(pt.t, tMax).toFixed(1)} ${scaleY(isVT ? pt.v : pt.s, yMax).toFixed(1)}`
      )
      .join(' ');
  }, [activePoints, isVT, tMax, yMax]);

  const shadedAreaPolygon = useMemo(() => {
    if (!isVT || currentT <= 0.01) return '';
    const x0 = scaleX(0, tMax);
    const y0 = scaleY(0, yMax);
    const x1 = scaleX(currentT, tMax);
    const y1 = scaleY(currentY, yMax);
    return `${x0},${y0} ${x1},${y1} ${x1},${y0}`;
  }, [isVT, currentT, currentY, tMax, yMax]);

  const shadedDistance = roundTo(0.5 * currentT * currentY, 2);

  return (
    <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#1F1F1F] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Synchronized kinematics graph view"
          className="flex items-center gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isVT}
            onClick={() => onSelectGraph?.('d-t')}
            className={[
              'ramp-lab-tab min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
              !isVT ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
            ].join(' ')}
          >
            Distance-Time (d-t)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isVT}
            onClick={() => onSelectGraph?.('v-t')}
            className={[
              'ramp-lab-tab min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
              isVT ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
            ].join(' ')}
          >
            Velocity-Time (v-t)
          </button>
        </div>

        <span className="font-studio-mono text-[11px] text-[#00D4AA]">
          {isVT
            ? `Gradient = acceleration (${acceleration.toFixed(2)} m/s²)`
            : `Gradient = speed (v = ${(currentMotion?.v ?? 0).toFixed(2)} m/s)`}
        </span>
      </div>

      <div className="p-3.5 space-y-2.5">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-label={isVT ? 'Live velocity-time graph with shaded triangle area' : 'Live distance-time graph showing upward acceleration curve'}
          className="w-full h-auto bg-[#050505] border border-[#1F1F1F] rounded"
        >
          {/* Gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const tv = roundTo(tMax * frac, 2);
            const yv = roundTo(yMax * frac, 2);
            return (
              <g key={frac}>
                <line
                  x1={scaleX(tv, tMax)}
                  y1={PAD.top}
                  x2={scaleX(tv, tMax)}
                  y2={PAD.top + PLOT_H}
                  stroke="rgba(255,255,255,0.06)"
                />
                <text
                  x={scaleX(tv, tMax)}
                  y={SVG_H - 12}
                  textAnchor="middle"
                  fill="#9CA3AF"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tv.toFixed(2)}
                </text>

                <line
                  x1={PAD.left}
                  y1={scaleY(yv, yMax)}
                  x2={PAD.left + PLOT_W}
                  y2={scaleY(yv, yMax)}
                  stroke="rgba(255,255,255,0.06)"
                />
                <text
                  x={PAD.left - 8}
                  y={scaleY(yv, yMax) + 3}
                  textAnchor="end"
                  fill="#9CA3AF"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {yv.toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line
            x1={PAD.left}
            y1={PAD.top}
            x2={PAD.left}
            y2={PAD.top + PLOT_H}
            stroke="#6B7280"
            strokeWidth="1.3"
          />
          <line
            x1={PAD.left}
            y1={PAD.top + PLOT_H}
            x2={PAD.left + PLOT_W}
            y2={PAD.top + PLOT_H}
            stroke="#6B7280"
            strokeWidth="1.3"
          />

          {/* Axis Labels */}
          <text
            x={PAD.left + PLOT_W / 2}
            y={SVG_H - 1}
            textAnchor="middle"
            fill="#C8CDD5"
            fontSize="10"
            fontFamily="IBM Plex Sans, sans-serif"
          >
            Time / s
          </text>
          <text
            x="13"
            y={PAD.top + PLOT_H / 2}
            textAnchor="middle"
            fill="#C8CDD5"
            fontSize="10"
            fontFamily="IBM Plex Sans, sans-serif"
            transform={`rotate(-90 13 ${PAD.top + PLOT_H / 2})`}
          >
            {isVT ? 'Velocity / m/s' : 'Distance / m'}
          </text>

          {/* Shaded Triangle Area under v-t graph */}
          {isVT && shadedAreaPolygon && (
            <polygon
              points={shadedAreaPolygon}
              fill="#00D4AA"
              fillOpacity="0.16"
              stroke="#00D4AA"
              strokeOpacity="0.35"
              strokeWidth="1"
            />
          )}

          {/* Faint full best-fit reference curve/line */}
          {fullPath && (
            <path
              d={fullPath}
              fill="none"
              stroke="#00D4AA"
              strokeOpacity="0.22"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}

          {/* Live trace up to current time */}
          {livePath && (
            <path
              d={livePath}
              fill="none"
              stroke="#00D4AA"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          )}

          {/* Plotted cross markers */}
          {plottedMarkers.map((pt, idx) => {
            const cx = scaleX(pt.t, tMax);
            const cy = scaleY(isVT ? pt.v : pt.s, yMax);
            return (
              <g key={idx}>
                <line x1={cx - 3.5} y1={cy - 3.5} x2={cx + 3.5} y2={cy + 3.5} stroke="#FF6B35" strokeWidth="1.4" />
                <line x1={cx - 3.5} y1={cy + 3.5} x2={cx + 3.5} y2={cy - 3.5} stroke="#FF6B35" strokeWidth="1.4" />
              </g>
            );
          })}

          {/* Live moving point */}
          <circle
            cx={scaleX(currentT, tMax)}
            cy={scaleY(currentY, yMax)}
            r="4.5"
            fill="#00D4AA"
            stroke="#050505"
            strokeWidth="1.5"
          />
        </svg>

        <div className="px-3 py-2 rounded-md bg-[#0A0A0A] border border-[#1F1F1F] text-xs text-[#C8CDD5]">
          <ScannableMarkdown variant="tutor" inline>
            {isVT
              ? `**Shaded triangle area:** $\\text{Area} = \\dfrac{1}{2}bh = \\dfrac{1}{2} \\times ${currentT.toFixed(2)} \\times ${currentY.toFixed(2)} = ${shadedDistance.toFixed(2)}\\text{ m}$ (distance travelled $s$).`
              : `**Upward curve:** Increasing gradient shows the toy car is accelerating along the slope ($v = \\dfrac{s}{t}$).`}
          </ScannableMarkdown>
        </div>
      </div>
    </section>
  );
}
