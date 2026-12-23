import React, { useId, useState } from 'react';
import { CHAPTER1_GRAPH_PRESETS } from '../../lib/kinematicsMath';

const SVG_W = 480;
const SVG_H = 220;
const PAD = { left: 46, right: 18, top: 18, bottom: 34 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

const X_TICKS = [0, 2, 4, 6, 8, 10];
const Y_TICKS = [0, 3, 6, 9, 12];

// Grounded in Chapter 1 Block 1: Toy Car Journey d-t Graph
const JOURNEY_STAGES = [
  {
    id: 'steady',
    interval: '0 to 4 s',
    label: 'Steady speed',
    speed: '1.5 m/s',
    t1: 0,
    d1: 0,
    t2: 4,
    d2: 6,
    takeawayTitle: 'Straight sloped line:',
    takeawayBody:
      'Distance rises 6.0 m in 4.0 s, giving a steady speed of 1.5 m/s (gradient = distance / time).',
  },
  {
    id: 'rest',
    interval: '4 to 7 s',
    label: 'At rest',
    speed: '0.0 m/s',
    t1: 4,
    d1: 6,
    t2: 7,
    d2: 6,
    takeawayTitle: 'Flat horizontal line:',
    takeawayBody:
      'Distance stays at 6.0 m for 3.0 s, so the gradient is zero and the toy car is stationary.',
  },
  {
    id: 'faster',
    interval: '7 to 10 s',
    label: 'Faster speed',
    speed: '2.0 m/s',
    t1: 7,
    d1: 6,
    t2: 10,
    d2: 12,
    takeawayTitle: 'Steeper straight line:',
    takeawayBody:
      'Distance rises 6.0 m in just 3.0 s, giving a steeper gradient and a faster speed of 2.0 m/s.',
  },
];

export default function CalmMotionPreview() {
  const [selectedStageId, setSelectedStageId] = useState('steady');
  const titleId = useId();
  const descId = useId();

  const preset = CHAPTER1_GRAPH_PRESETS[1];
  const activeStage =
    JOURNEY_STAGES.find((stage) => stage.id === selectedStageId) || JOURNEY_STAGES[0];

  const xOf = (t) => PAD.left + (t / preset.tMax) * PLOT_W;
  const yOf = (d) => PAD.top + PLOT_H - (d / preset.dMax) * PLOT_H;

  const fullTracePoints = preset.dtPoints
    .map((pt) => `${xOf(pt.t).toFixed(1)},${yOf(pt.y).toFixed(1)}`)
    .join(' ');

  return (
    <figure className="hero-calm-preview-card" aria-label="Chapter 1 distance-time graph preview">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-display text-sm font-semibold m-0 hero-calm-heading-text">
            Distance-Time Graph Preview
          </p>
          <p className="text-xs mt-0.5 m-0 hero-calm-muted-text">
            Select a stage to see how slope shows speed. Static by default.
          </p>
        </div>
        <span className="font-mono text-xs hero-calm-cta-text">
          Distance-Time Graphs
        </span>
      </figcaption>

      <div className="hero-calm-preview-plot">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
        >
          <title id={titleId}>
            Chapter 1 Toy Car Distance-Time Graph
          </title>
          <desc id={descId}>
            Distance-time graph from 0 to 10 seconds with three straight segments: steady speed 1.5 metres per second from 0 to 4 seconds, stationary at 6 metres from 4 to 7 seconds, and faster steady speed 2.0 metres per second from 7 to 10 seconds. Currently highlighted: {activeStage.interval}, {activeStage.label}, {activeStage.speed}.
          </desc>

          {/* Horizontal gridlines */}
          {Y_TICKS.map((dVal) => {
            const py = yOf(dVal);
            return (
              <g key={`y-${dVal}`}>
                <line
                  x1={PAD.left}
                  y1={py}
                  x2={SVG_W - PAD.right}
                  y2={py}
                  stroke="var(--calm-plot-grid)"
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 8}
                  y={py + 3.5}
                  textAnchor="end"
                  fill="var(--calm-muted)"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {dVal}
                </text>
              </g>
            );
          })}

          {/* Vertical gridlines */}
          {X_TICKS.map((tVal) => {
            const px = xOf(tVal);
            return (
              <g key={`x-${tVal}`}>
                <line
                  x1={px}
                  y1={PAD.top}
                  x2={px}
                  y2={PAD.top + PLOT_H}
                  stroke="var(--calm-plot-grid)"
                  strokeWidth="1"
                />
                <text
                  x={px}
                  y={SVG_H - 12}
                  textAnchor="middle"
                  fill="var(--calm-muted)"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tVal}s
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
            stroke="var(--calm-plot-axis)"
            strokeWidth="1.25"
          />
          <line
            x1={PAD.left}
            y1={PAD.top + PLOT_H}
            x2={SVG_W - PAD.right}
            y2={PAD.top + PLOT_H}
            stroke="var(--calm-plot-axis)"
            strokeWidth="1.25"
          />

          {/* Axis labels */}
          <text
            x={PAD.left + 8}
            y={PAD.top + 11}
            fill="var(--calm-body)"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
          >
            Distance (m)
          </text>
          <text
            x={SVG_W - PAD.right}
            y={PAD.top + PLOT_H - 8}
            textAnchor="end"
            fill="var(--calm-body)"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
          >
            Time (s)
          </text>

          {/* Subtle full journey trace */}
          <polyline
            points={fullTracePoints}
            fill="none"
            stroke="var(--calm-plot-trace)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Selected segment highlight */}
          <line
            x1={xOf(activeStage.t1)}
            y1={yOf(activeStage.d1)}
            x2={xOf(activeStage.t2)}
            y2={yOf(activeStage.d2)}
            stroke="var(--calm-cta)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />

          {/* Start and end markers for selected segment */}
          <circle
            cx={xOf(activeStage.t1)}
            cy={yOf(activeStage.d1)}
            r="4.5"
            fill="var(--calm-ground)"
            stroke="var(--calm-cta)"
            strokeWidth="2.25"
          />
          <circle
            cx={xOf(activeStage.t2)}
            cy={yOf(activeStage.d2)}
            r="4.5"
            fill="var(--calm-cta)"
            stroke="var(--calm-ground)"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Three calm stage selectors */}
      <div
        className="hero-calm-segment-grid"
        role="group"
        aria-label="Inspect journey stage on the distance-time graph"
      >
        {JOURNEY_STAGES.map((stage) => {
          const isSelected = stage.id === activeStage.id;
          return (
            <button
              key={stage.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedStageId(stage.id)}
              className="hero-calm-segment-btn"
            >
              <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                <span
                  aria-hidden="true"
                  className="inline-block w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor: isSelected ? 'var(--calm-cta)' : 'var(--calm-plot-axis)',
                  }}
                />
                <span>{stage.interval}</span>
              </span>
              <span className="font-display text-xs font-semibold leading-snug">
                {stage.label}
              </span>
              <span
                className="font-mono text-xs tabular-nums"
                style={{ color: isSelected ? 'var(--calm-cta)' : 'var(--calm-body)' }}
              >
                {stage.speed}
              </span>
            </button>
          );
        })}
      </div>

      {/* Single calm takeaway sentence */}
      <div className="hero-calm-takeaway" aria-live="polite">
        <strong className="font-semibold hero-calm-heading-text">
          {activeStage.takeawayTitle}
        </strong>{' '}
        <span>{activeStage.takeawayBody}</span>
      </div>

      {/* Semantic data table alternative (WCAG 1.1.1) tucked inside native <details> */}
      <details className="hero-calm-disclosure">
        <summary>View graph data table</summary>
        <div className="hero-calm-table-wrap">
          <table className="hero-calm-table">
            <caption>Toy car distance-time stages</caption>
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Distance</th>
                <th scope="col">Speed</th>
                <th scope="col">Motion</th>
              </tr>
            </thead>
            <tbody>
              {JOURNEY_STAGES.map((stage) => (
                <tr key={stage.id}>
                  <th scope="row" className="font-mono font-normal tabular-nums hero-calm-heading-text">
                    {stage.interval}
                  </th>
                  <td className="font-mono tabular-nums hero-calm-body-text">
                    {stage.d1} to {stage.d2} m
                  </td>
                  <td className="font-mono tabular-nums hero-calm-cta-text">
                    {stage.speed}
                  </td>
                  <td className="hero-calm-body-text">{stage.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
