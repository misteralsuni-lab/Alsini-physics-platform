import React, { useId, useRef, useState } from 'react';
import { DT_HYBRID_PILLS, DT_HYBRID_SEGMENTS } from '../../lib/motionCasesData';

const SVG_W = 520;
const SVG_H = 240;
const PAD = { left: 52, right: 24, top: 18, bottom: 42 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

const T_MAX = 10;
const D_MAX = 12;
const T_TICKS = [0, 2, 4, 6, 8, 10];
const D_TICKS = [0, 3, 6, 9, 12];

function xOf(t) {
  return PAD.left + (t / T_MAX) * PLOT_W;
}

function yOf(d) {
  return PAD.top + PLOT_H - (d / D_MAX) * PLOT_H;
}

export default function DtHybridCard() {
  const [activePill, setActivePill] = useState('steady');
  const [highlightedCombinedId, setHighlightedCombinedId] = useState('steady');
  const tabRefs = useRef({});
  const titleId = useId();
  const descId = useId();

  const isCombined = activePill === 'combined';
  const activeSegment =
    DT_HYBRID_SEGMENTS.find((s) => s.id === (isCombined ? highlightedCombinedId : activePill)) ||
    DT_HYBRID_SEGMENTS[0];

  const handleTabKeyDown = (event) => {
    const idx = DT_HYBRID_PILLS.findIndex((p) => p.id === activePill);
    let next = idx;
    if (event.key === 'ArrowRight') next = (idx + 1) % DT_HYBRID_PILLS.length;
    else if (event.key === 'ArrowLeft') next = (idx - 1 + DT_HYBRID_PILLS.length) % DT_HYBRID_PILLS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = DT_HYBRID_PILLS.length - 1;
    else return;

    event.preventDefault();
    const target = DT_HYBRID_PILLS[next];
    setActivePill(target.id);
    tabRefs.current[target.id]?.focus();
  };

  const x1 = xOf(activeSegment.t1);
  const y1 = yOf(activeSegment.d1);
  const x2 = xOf(activeSegment.t2);
  const y2 = yOf(activeSegment.d2);

  return (
    <section className="mcd-section-card" aria-labelledby="sec2-heading">
      <div className="mcd-card-header">
        <div>
          <p className="mcd-eyebrow">Section 2 · Distance-Time Hybrid · Block 1 (Spec 1.3 to 1.4)</p>
          <h2 id="sec2-heading" className="mcd-card-title">
            Isolate Each Slope, Then Combine Into One 10 s Journey
          </h2>
        </div>
      </div>

      {/* 4 single-row pills */}
      <div role="tablist" aria-label="Distance-time motion cases" className="mcd-tablist mcd-tablist-border">
        {DT_HYBRID_PILLS.map((pill) => {
          const selected = pill.id === activePill;
          return (
            <button
              key={pill.id}
              ref={(el) => {
                tabRefs.current[pill.id] = el;
              }}
              type="button"
              role="tab"
              id={`dt-tab-${pill.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActivePill(pill.id)}
              onKeyDown={handleTabKeyDown}
              className="mcd-tab"
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      <div className="mcd-split-shell" role="tabpanel" aria-labelledby={`dt-tab-${activePill}`}>
        <div className="mcd-split-grid">
          <div className="mcd-plot-frame">
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-labelledby={`${titleId} ${descId}`}
              className="mcd-plot-svg"
            >
              <title id={titleId}>
                {isCombined
                  ? 'Combined 0 to 10 second distance-time journey'
                  : `Isolated distance-time segment: ${activeSegment.shortTitle}`}
              </title>
              <desc id={descId}>
                Distance-time graph with Time (s) from 0 to 10 and Distance (m) from 0 to 12. Active segment: {activeSegment.shortTitle}, {activeSegment.interval}, speed {activeSegment.speed.toFixed(1)} metres per second.
              </desc>

              {D_TICKS.map((dv) => (
                <g key={`d-${dv}`}>
                  <line x1={PAD.left} y1={yOf(dv)} x2={PAD.left + PLOT_W} y2={yOf(dv)} stroke="var(--calm-plot-grid)" strokeWidth="1" />
                  <text x={PAD.left - 9} y={yOf(dv) + 3.5} textAnchor="end" fill="var(--calm-plot-label)" fontSize="11" fontFamily="JetBrains Mono, monospace">
                    {dv}
                  </text>
                </g>
              ))}

              {T_TICKS.map((tv) => (
                <g key={`t-${tv}`}>
                  <line x1={xOf(tv)} y1={PAD.top} x2={xOf(tv)} y2={PAD.top + PLOT_H} stroke="var(--calm-plot-grid)" strokeWidth="1" />
                  <text x={xOf(tv)} y={PAD.top + PLOT_H + 16} textAnchor="middle" fill="var(--calm-plot-label)" fontSize="11" fontFamily="JetBrains Mono, monospace">
                    {tv}
                  </text>
                </g>
              ))}

              {/* Subtle highlight band for active segment */}
              <rect x={x1} y={PAD.top} width={Math.max(0, x2 - x1)} height={PLOT_H} fill="var(--calm-cta-soft)" />

              {/* Axes */}
              <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + PLOT_H} stroke="var(--calm-plot-axis)" strokeWidth="1.5" />
              <line x1={PAD.left} y1={PAD.top + PLOT_H} x2={PAD.left + PLOT_W} y2={PAD.top + PLOT_H} stroke="var(--calm-plot-axis)" strokeWidth="1.5" />

              <text x={16} y={PAD.top + PLOT_H / 2} textAnchor="middle" transform={`rotate(-90 16 ${PAD.top + PLOT_H / 2})`} fill="var(--calm-plot-label)" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">
                Distance (m)
              </text>
              <text x={PAD.left + PLOT_W / 2} y={SVG_H - 6} textAnchor="middle" fill="var(--calm-plot-label)" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">
                Time (s)
              </text>

              {/* Combined mode renders all 3 interactive segments; isolated pills render ONLY the selected segment */}
              {isCombined &&
                DT_HYBRID_SEGMENTS.map((seg) => {
                  const isActive = seg.id === activeSegment.id;
                  return (
                    <g key={seg.id}>
                      <line
                        x1={xOf(seg.t1)}
                        y1={yOf(seg.d1)}
                        x2={xOf(seg.t2)}
                        y2={yOf(seg.d2)}
                        stroke={isActive ? 'var(--calm-cta)' : 'var(--calm-plot-trace)'}
                        strokeWidth={isActive ? '3.75' : '2.25'}
                        strokeLinecap="round"
                      />
                      <line
                        x1={xOf(seg.t1)}
                        y1={yOf(seg.d1)}
                        x2={xOf(seg.t2)}
                        y2={yOf(seg.d2)}
                        stroke="transparent"
                        strokeWidth="18"
                        className="cursor-pointer"
                        onMouseEnter={() => setHighlightedCombinedId(seg.id)}
                        onClick={() => setHighlightedCombinedId(seg.id)}
                      />
                    </g>
                  );
                })}

              {!isCombined && (
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--calm-cta)" strokeWidth="3.5" strokeLinecap="round" />
              )}

              {/* Rise/run guide when sloped */}
              {activeSegment.isSloped && (
                <g aria-hidden="true">
                  <line x1={x1} y1={y1} x2={x2} y2={y1} stroke="var(--calm-cta)" strokeDasharray="5 4" strokeWidth="1.4" />
                  <line x1={x2} y1={y1} x2={x2} y2={y2} stroke="var(--calm-cta)" strokeDasharray="5 4" strokeWidth="1.4" />
                  <text x={(x1 + x2) / 2} y={y1 > PAD.top + PLOT_H - 18 ? y1 - 6 : y1 + 14} textAnchor="middle" fill="var(--calm-heading)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                    {activeSegment.runLabel}
                  </text>
                  <text x={x2 > SVG_W - 110 ? x2 - 8 : x2 + 8} y={(y1 + y2) / 2 + 4} textAnchor={x2 > SVG_W - 110 ? 'end' : 'start'} fill="var(--calm-heading)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                    {activeSegment.riseLabel}
                  </text>
                </g>
              )}

              <circle cx={x1} cy={y1} r="4.5" fill="var(--calm-ground)" stroke="var(--calm-cta)" strokeWidth="2.25" />
              <circle cx={x2} cy={y2} r="4.5" fill="var(--calm-cta)" stroke="var(--calm-ground)" strokeWidth="1.5" />
            </svg>
          </div>

          <div className="mcd-info-col" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <h3 className="mcd-sub-title">{activeSegment.shortTitle}</h3>
              <span className="font-mono text-xs" style={{ color: 'var(--calm-muted)' }}>
                {activeSegment.interval}
              </span>
            </div>

            {isCombined && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Highlight a combined journey segment">
                {DT_HYBRID_SEGMENTS.map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    aria-pressed={seg.id === activeSegment.id}
                    onMouseEnter={() => setHighlightedCombinedId(seg.id)}
                    onClick={() => setHighlightedCombinedId(seg.id)}
                    className="mcd-chip-btn"
                  >
                    {seg.interval} ({seg.shortTitle})
                  </button>
                ))}
              </div>
            )}

            <div className="mcd-formula-box" aria-label={activeSegment.formula.ariaLabel}>
              <span className="mcd-formula-expr" aria-hidden="true">
                <span>{activeSegment.formula.lhs} =</span>
                <span className="mcd-frac">
                  <span className="mcd-frac-num">{activeSegment.formula.num}</span>
                  <span className="mcd-frac-den">{activeSegment.formula.den}</span>
                </span>
                <span>=</span>
                <strong style={{ color: 'var(--calm-cta)' }}>{activeSegment.formula.result}</strong>
              </span>
            </div>

            <p className="m-0 text-sm" style={{ color: 'var(--calm-body)' }}>
              <strong style={{ color: 'var(--calm-heading)' }}>{activeSegment.takeawayAnchor}</strong>{' '}
              {activeSegment.takeawayBody}
            </p>

            <details className="mcd-details">
              <summary>View distance-time data table</summary>
              <table className="mcd-table">
                <caption>Toy car distance-time segments</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Distance</th>
                    <th scope="col">Speed</th>
                  </tr>
                </thead>
                <tbody>
                  {DT_HYBRID_SEGMENTS.map((seg) => (
                    <tr key={seg.id}>
                      <th scope="row" className="font-mono font-normal">{seg.interval}</th>
                      <td className="font-mono">{seg.d1} to {seg.d2} m</td>
                      <td className="font-mono">{seg.speed.toFixed(1)} m/s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>
        </div>
      </div>
    </section>
  );
}
