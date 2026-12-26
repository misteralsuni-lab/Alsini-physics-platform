import React, { useId, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { BLOCK2_ACCEL_EXAMPLES } from '../../lib/motionCasesData';

const SVG_W = 520;
const SVG_H = 240;
const PAD = { left: 52, right: 24, top: 18, bottom: 42 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function toX(t, tMax) {
  return PAD.left + (t / tMax) * PLOT_W;
}

function toY(v, vMax) {
  return PAD.top + PLOT_H - (v / vMax) * PLOT_H;
}

export default function AccelerationFadeCard() {
  const [activeId, setActiveId] = useState(BLOCK2_ACCEL_EXAMPLES[0].id);
  const tabRefs = useRef({});
  const titleId = useId();
  const descId = useId();

  const example =
    BLOCK2_ACCEL_EXAMPLES.find((item) => item.id === activeId) || BLOCK2_ACCEL_EXAMPLES[0];

  const handleKeyDown = (event) => {
    const idx = BLOCK2_ACCEL_EXAMPLES.findIndex((item) => item.id === activeId);
    let next = idx;
    if (event.key === 'ArrowRight') next = (idx + 1) % BLOCK2_ACCEL_EXAMPLES.length;
    else if (event.key === 'ArrowLeft') next = (idx - 1 + BLOCK2_ACCEL_EXAMPLES.length) % BLOCK2_ACCEL_EXAMPLES.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = BLOCK2_ACCEL_EXAMPLES.length - 1;
    else return;

    event.preventDefault();
    const target = BLOCK2_ACCEL_EXAMPLES[next];
    setActiveId(target.id);
    tabRefs.current[target.id]?.focus();
  };

  const x1 = toX(0, example.tMax);
  const y1 = toY(example.u, example.vMax);
  const x2 = toX(example.t, example.tMax);
  const y2 = toY(example.v, example.vMax);
  const yZero = toY(0, example.vMax);

  return (
    <section className="mcd-section-card" aria-labelledby="sec1-heading">
      <div className="mcd-card-header">
        <div>
          <p className="mcd-eyebrow">Section 1 · Block 2 Acceleration Fade · Spec 1.6</p>
          <h2 id="sec1-heading" className="mcd-card-title">
            Why Subtracting Initial Velocity (u) Matters
          </h2>
        </div>

        <div role="tablist" aria-label="Block 2 acceleration examples" className="mcd-tablist">
          {BLOCK2_ACCEL_EXAMPLES.map((item) => {
            const selected = item.id === example.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                type="button"
                role="tab"
                id={`accel-tab-${item.id}`}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveId(item.id)}
                onKeyDown={handleKeyDown}
                className="mcd-tab"
              >
                {item.stepLabel}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="mcd-split-shell"
        role="tabpanel"
        aria-labelledby={`accel-tab-${example.id}`}
      >
        <div className="mcd-split-grid">
          <div className="mcd-plot-frame">
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-labelledby={`${titleId} ${descId}`}
              className="mcd-plot-svg"
            >
              <title id={titleId}>{example.stepLabel}: {example.title}</title>
              <desc id={descId}>
                Velocity-time graph from 0 to 2.5 seconds showing velocity rising linearly from {example.u.toFixed(1)} to {example.v.toFixed(1)} metres per second, giving acceleration 2.0 metres per second squared.
              </desc>

              {example.vTicks.map((vv) => (
                <g key={`v-${vv}`}>
                  <line
                    x1={PAD.left}
                    y1={toY(vv, example.vMax)}
                    x2={PAD.left + PLOT_W}
                    y2={toY(vv, example.vMax)}
                    stroke="var(--calm-plot-grid)"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD.left - 9}
                    y={toY(vv, example.vMax) + 3.5}
                    textAnchor="end"
                    fill="var(--calm-plot-label)"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {vv}
                  </text>
                </g>
              ))}

              {example.tTicks.map((tv) => (
                <g key={`t-${tv}`}>
                  <line
                    x1={toX(tv, example.tMax)}
                    y1={PAD.top}
                    x2={toX(tv, example.tMax)}
                    y2={PAD.top + PLOT_H}
                    stroke="var(--calm-plot-grid)"
                    strokeWidth="1"
                  />
                  <text
                    x={toX(tv, example.tMax)}
                    y={PAD.top + PLOT_H + 16}
                    textAnchor="middle"
                    fill="var(--calm-plot-label)"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tv}
                  </text>
                </g>
              ))}

              {/* Visual highlight of the starting offset u > 0 that must be subtracted */}
              {example.u > 0 && (
                <g aria-hidden="true">
                  <rect
                    x={x1}
                    y={y1}
                    width={x2 - x1}
                    height={yZero - y1}
                    fill="var(--calm-alert-soft)"
                  />
                  <text
                    x={x1 + 10}
                    y={yZero - 6}
                    fill="var(--calm-alert)"
                    fontSize="10.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Initial u = {example.u.toFixed(1)} m/s (subtract this)
                  </text>
                </g>
              )}

              {/* Axes */}
              <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + PLOT_H} stroke="var(--calm-plot-axis)" strokeWidth="1.5" />
              <line x1={PAD.left} y1={PAD.top + PLOT_H} x2={PAD.left + PLOT_W} y2={PAD.top + PLOT_H} stroke="var(--calm-plot-axis)" strokeWidth="1.5" />

              <text
                x={16}
                y={PAD.top + PLOT_H / 2}
                textAnchor="middle"
                transform={`rotate(-90 16 ${PAD.top + PLOT_H / 2})`}
                fill="var(--calm-plot-label)"
                fontSize="11"
                fontFamily="IBM Plex Sans, sans-serif"
              >
                Velocity (m/s)
              </text>
              <text
                x={PAD.left + PLOT_W / 2}
                y={SVG_H - 6}
                textAnchor="middle"
                fill="var(--calm-plot-label)"
                fontSize="11"
                fontFamily="IBM Plex Sans, sans-serif"
              >
                Time (s)
              </text>

              {/* Rise/run gradient triangle */}
              <line x1={x1} y1={y1} x2={x2} y2={y1} stroke="var(--calm-cta)" strokeDasharray="5 4" strokeWidth="1.5" />
              <line x1={x2} y1={y1} x2={x2} y2={y2} stroke="var(--calm-cta)" strokeDasharray="5 4" strokeWidth="1.5" />
              <text x={(x1 + x2) / 2} y={y1 - 6} textAnchor="middle" fill="var(--calm-heading)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                t = 2.5 s
              </text>
              <text x={x2 - 8} y={(y1 + y2) / 2 + 4} textAnchor="end" fill="var(--calm-heading)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                v - u = {(example.v - example.u).toFixed(1)} m/s
              </text>

              {/* Main velocity-time line */}
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--calm-cta)" strokeWidth="3.25" strokeLinecap="round" />
              <circle cx={x1} cy={y1} r="4.5" fill="var(--calm-ground)" stroke="var(--calm-cta)" strokeWidth="2.25" />
              <circle cx={x2} cy={y2} r="4.5" fill="var(--calm-cta)" stroke="var(--calm-ground)" strokeWidth="1.5" />
            </svg>
          </div>

          <div className="mcd-info-col" aria-live="polite">
            <h3 className="mcd-sub-title">{example.title}</h3>

            {/* Correct stacked fraction */}
            <div className="mcd-formula-box" aria-label={example.formula.ariaLabel}>
              <span className="mcd-formula-expr" aria-hidden="true">
                <span>{example.formula.lhs} =</span>
                <span className="mcd-frac">
                  <span className="mcd-frac-num">{example.formula.num}</span>
                  <span className="mcd-frac-den">{example.formula.den}</span>
                </span>
                <span>=</span>
                <strong style={{ color: 'var(--calm-cta)' }}>{example.formula.result}</strong>
              </span>
            </div>

            <ul className="mcd-bullet-list">
              {example.bullets.map((item) => (
                <li key={item.anchor}>
                  <strong>{item.anchor}</strong> {item.text}
                </li>
              ))}
            </ul>

            {/* Contrasting trap highlight */}
            <div
              className={example.trapNote.showTrap ? 'mcd-trap-box mcd-trap-alert' : 'mcd-trap-box'}
            >
              <div className="flex items-center gap-2 font-display text-xs font-semibold">
                {example.trapNote.showTrap && (
                  <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: 'var(--calm-alert)' }} aria-hidden="true" />
                )}
                <span>{example.trapNote.title}</span>
              </div>
              {example.trapNote.showTrap && (
                <div className="mt-2 mb-1.5" aria-label={example.trapNote.wrongAriaLabel}>
                  <span className="mcd-formula-expr mcd-formula-wrong" aria-hidden="true">
                    <span>a =</span>
                    <span className="mcd-frac">
                      <span className="mcd-frac-num">{example.trapNote.wrongNum}</span>
                      <span className="mcd-frac-den">{example.trapNote.wrongDen}</span>
                    </span>
                    <span>= {example.trapNote.wrongResult} (wrong)</span>
                  </span>
                </div>
              )}
              <p className="m-0 text-xs" style={{ color: 'var(--calm-body)' }}>
                {example.trapNote.body}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
