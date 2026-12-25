import React, { useId } from 'react';
import { CHAPTER1_GRAPH_PRESETS } from '../../lib/kinematicsMath';

const SVG_W = 460;
const SVG_H = 196;
const PAD = { left: 46, right: 20, top: 14, bottom: 38 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

const X_TICKS = [0, 2, 4, 6, 8, 10];
const Y_TICKS = [0, 3, 6, 9, 12];

/**
 * Compact read-only copy of the Block 1 Toy Car distance-time graph embedded
 * inside Slide 5 ("Reading Gradient from a Distance-Time Graph") so students
 * can read coordinates directly beside the worked example without flipping slides.
 */
export default function CompactDtGraphCard() {
  const titleId = useId();
  const preset = CHAPTER1_GRAPH_PRESETS[1];
  const xOf = (t) => PAD.left + (t / preset.tMax) * PLOT_W;
  const yOf = (d) => PAD.top + PLOT_H - (d / preset.dMax) * PLOT_H;

  const polyline = preset.dtPoints
    .map((pt) => `${xOf(pt.t).toFixed(1)},${yOf(pt.y).toFixed(1)}`)
    .join(' ');

  const x1 = xOf(7);
  const y1 = yOf(6);
  const x2 = xOf(10);
  const y2 = yOf(12);

  return (
    <figure className="m-0 rounded-md bg-[#050505] border border-white/[0.08] p-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-studio-mono text-[#9CA3AF]">
        <span className="text-[#F5F5F5] font-medium">Toy Car Distance-Time Graph</span>
        <span className="text-[#FF6B35]">7 s to 10 s</span>
      </div>
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-labelledby={titleId}
        className="w-full h-auto block select-none"
      >
        <title id={titleId}>
          Distance-time graph showing distance rising from 6.0 m at 7 s to 12.0 m at 10 s
        </title>

        {Y_TICKS.map((yv) => (
          <g key={`cy-${yv}`}>
            <line
              x1={PAD.left}
              y1={yOf(yv)}
              x2={PAD.left + PLOT_W}
              y2={yOf(yv)}
              stroke="var(--calm-plot-grid, rgba(255,255,255,0.06))"
              strokeWidth="1"
            />
            <text
              x={PAD.left - 7}
              y={yOf(yv) + 3.5}
              textAnchor="end"
              fill="var(--calm-plot-label, #9CA3AF)"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {yv}
            </text>
          </g>
        ))}

        {X_TICKS.map((tv) => (
          <g key={`cx-${tv}`}>
            <line
              x1={xOf(tv)}
              y1={PAD.top}
              x2={xOf(tv)}
              y2={PAD.top + PLOT_H}
              stroke="var(--calm-plot-grid, rgba(255,255,255,0.06))"
              strokeWidth="1"
            />
            <text
              x={xOf(tv)}
              y={PAD.top + PLOT_H + 14}
              textAnchor="middle"
              fill="var(--calm-plot-label, #9CA3AF)"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {tv} s
            </text>
          </g>
        ))}

        {/* Axes */}
        <line
          x1={PAD.left}
          y1={PAD.top}
          x2={PAD.left}
          y2={PAD.top + PLOT_H}
          stroke="var(--calm-plot-axis, rgba(255,255,255,0.28))"
          strokeWidth="1.2"
        />
        <line
          x1={PAD.left}
          y1={PAD.top + PLOT_H}
          x2={PAD.left + PLOT_W}
          y2={PAD.top + PLOT_H}
          stroke="var(--calm-plot-axis, rgba(255,255,255,0.28))"
          strokeWidth="1.2"
        />

        {/* Axis Titles */}
        <text
          x={14}
          y={PAD.top + PLOT_H / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${PAD.top + PLOT_H / 2})`}
          fill="var(--calm-plot-label, #9CA3AF)"
          fontSize="10"
          fontFamily="IBM Plex Sans, sans-serif"
        >
          Distance (m)
        </text>
        <text
          x={PAD.left + PLOT_W / 2}
          y={SVG_H - 5}
          textAnchor="middle"
          fill="var(--calm-plot-label, #9CA3AF)"
          fontSize="10"
          fontFamily="IBM Plex Sans, sans-serif"
        >
          Time (s)
        </text>

        {/* Full curve */}
        <polyline
          points={polyline}
          fill="none"
          stroke="var(--calm-cta, #00D4AA)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Highlighted 7 s to 10 s rise/run triangle */}
        <line x1={x1} y1={y1} x2={x2} y2={y1} stroke="var(--calm-alert, #FF6B35)" strokeDasharray="4 3" strokeWidth="1.4" />
        <line x1={x2} y1={y1} x2={x2} y2={y2} stroke="var(--calm-alert, #FF6B35)" strokeDasharray="4 3" strokeWidth="1.4" />
        <text x={(x1 + x2) / 2} y={y1 + 14} textAnchor="middle" fill="var(--calm-alert, #FF6B35)" fontSize="10" fontFamily="JetBrains Mono, monospace">
          t = 3.0 s
        </text>
        <text x={x2 - 8} y={(y1 + y2) / 2 + 3} textAnchor="end" fill="var(--calm-alert, #FF6B35)" fontSize="10" fontFamily="JetBrains Mono, monospace">
          s = 6.0 m
        </text>

        {/* Segment endpoints */}
        <circle cx={x1} cy={y1} r="4" fill="var(--calm-ground, #050505)" stroke="var(--calm-alert, #FF6B35)" strokeWidth="2" />
        <circle cx={x2} cy={y2} r="4" fill="var(--calm-alert, #FF6B35)" stroke="var(--calm-ground, #050505)" strokeWidth="1.5" />
      </svg>
    </figure>
  );
}
