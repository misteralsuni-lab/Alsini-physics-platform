import React, { useId, useRef, useState } from 'react';
import {
  VT_HYBRID_PILLS,
  VT_ISOLATED_CASES,
  VT_COMBINED_STAGES,
  computeVtSegmentArea,
} from '../../lib/motionCasesData';

const SVG_W = 520;
const SVG_H = 248;
const PAD = { left: 52, right: 24, top: 18, bottom: 42 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function toX(t, tMax) {
  return PAD.left + (t / tMax) * PLOT_W;
}

function toY(v, vMax) {
  return PAD.top + PLOT_H - (v / vMax) * PLOT_H;
}

export default function VtHybridCard() {
  const [activePill, setActivePill] = useState('constant');
  const [readMode, setReadMode] = useState('gradient'); // 'gradient' | 'area'
  const [highlightedStageId, setHighlightedStageId] = useState(VT_COMBINED_STAGES[0].id);
  const tabRefs = useRef({});
  const titleId = useId();
  const descId = useId();

  const isCombined = activePill === 'combined';
  const isolatedCase = !isCombined ? VT_ISOLATED_CASES[activePill] : null;
  const activeStage = isCombined
    ? VT_COMBINED_STAGES.find((s) => s.id === highlightedStageId) || VT_COMBINED_STAGES[0]
    : null;

  const tMax = isCombined ? 10 : isolatedCase.tMax;
  const vMax = 10;
  const tTicks = isCombined ? [0, 2, 4, 6, 8, 10] : isolatedCase.tTicks;
  const vTicks = [0, 2, 4, 6, 8, 10];

  const handleTabKeyDown = (event) => {
    const idx = VT_HYBRID_PILLS.findIndex((p) => p.id === activePill);
    let next = idx;
    if (event.key === 'ArrowRight') next = (idx + 1) % VT_HYBRID_PILLS.length;
    else if (event.key === 'ArrowLeft') next = (idx - 1 + VT_HYBRID_PILLS.length) % VT_HYBRID_PILLS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = VT_HYBRID_PILLS.length - 1;
    else return;

    event.preventDefault();
    const target = VT_HYBRID_PILLS[next];
    setActivePill(target.id);
    tabRefs.current[target.id]?.focus();
  };

  const seg = isCombined ? activeStage : isolatedCase;
  const area = computeVtSegmentArea(seg.t1, seg.t2, seg.v1, seg.v2);
  const x1 = toX(seg.t1, tMax);
  const y1 = toY(seg.v1, vMax);
  const x2 = toX(seg.t2, tMax);
  const y2 = toY(seg.v2, vMax);
  const yZero = toY(0, vMax);
  const yBase = toY(area.vBase, vMax);

  return (
    <section className="mcd-section-card" aria-labelledby="sec3-heading">
      <div className="mcd-card-header">
        <div>
          <p className="mcd-eyebrow">Section 3 · Velocity-Time Hybrid · Block 3 (Spec 1.7 to 1.9)</p>
          <h2 id="sec3-heading" className="mcd-card-title">
            Gradient Gives Acceleration (a), Area Down to v = 0 Gives Distance (s)
          </h2>
        </div>

        {/* Quiet Gradient (a) | Area (s) toggle */}
        <div className="mcd-quiet-toggle" role="group" aria-label="Velocity-time reading mode">
          <button
            type="button"
            aria-pressed={readMode === 'gradient'}
            onClick={() => setReadMode('gradient')}
            className="mcd-quiet-btn"
          >
            Gradient (a)
          </button>
          <button
            type="button"
            aria-pressed={readMode === 'area'}
            onClick={() => setReadMode('area')}
            className="mcd-quiet-btn"
          >
            Area (s)
          </button>
        </div>
      </div>

      {/* 5 single-row pills */}
      <div role="tablist" aria-label="Velocity-time motion cases" className="mcd-tablist mcd-tablist-border">
        {VT_HYBRID_PILLS.map((pill) => {
          const selected = pill.id === activePill;
          return (
            <button
              key={pill.id}
              ref={(el) => {
                tabRefs.current[pill.id] = el;
              }}
              type="button"
              role="tab"
              id={`vt-tab-${pill.id}`}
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

      <div className="mcd-split-shell" role="tabpanel" aria-labelledby={`vt-tab-${activePill}`}>
        <div className="mcd-split-grid">
          <div className="mcd-plot-frame">
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-labelledby={`${titleId} ${descId}`}
              className="mcd-plot-svg"
            >
              <title id={titleId}>
                {isCombined ? 'Combined 0 to 10 second velocity-time journey' : isolatedCase.title}
              </title>
              <desc id={descId}>
                Velocity-time graph showing {isCombined ? activeStage.title : isolatedCase.title} in {readMode === 'area' ? 'area' : 'gradient'} mode.
              </desc>

              {vTicks.map((vv) => (
                <g key={`vv-${vv}`}>
                  <line x1={PAD.left} y1={toY(vv, vMax)} x2={PAD.left + PLOT_W} y2={toY(vv, vMax)} stroke="var(--calm-plot-grid)" strokeWidth="1" />
                  <text x={PAD.left - 9} y={toY(vv, vMax) + 3.5} textAnchor="end" fill="var(--calm-plot-label)" fontSize="11" fontFamily="JetBrains Mono, monospace">
                    {vv}
                  </text>
                </g>
              ))}

              {tTicks.map((tv) => (
                <g key={`vt-${tv}`}>
                  <line x1={toX(tv, tMax)} y1={PAD.top} x2={toX(tv, tMax)} y2={PAD.top + PLOT_H} stroke="var(--calm-plot-grid)" strokeWidth="1" />
                  <text x={toX(tv, tMax)} y={PAD.top + PLOT_H + 16} textAnchor="middle" fill="var(--calm-plot-label)" fontSize="11" fontFamily="JetBrains Mono, monospace">
                    {tv}
                  </text>
                </g>
              ))}

              {/* Shaded area down to v = 0 (bottom rectangle + top triangle separately) */}
              {readMode === 'area' && (
                <g aria-hidden="true">
                  {area.rectArea > 0 && (
                    <rect
                      x={x1}
                      y={yBase}
                      width={Math.max(0, x2 - x1)}
                      height={Math.max(0, yZero - yBase)}
                      fill="var(--calm-cta)"
                      fillOpacity="0.22"
                      stroke="var(--calm-cta)"
                      strokeOpacity="0.65"
                      strokeWidth="1.25"
                    />
                  )}
                  {area.triArea > 0 && (
                    <polygon
                      points={`${x1},${yBase} ${x1},${y1} ${x2},${y2} ${x2},${yBase}`}
                      fill="var(--calm-tertiary)"
                      fillOpacity="0.28"
                      stroke="var(--calm-tertiary)"
                      strokeOpacity="0.75"
                      strokeWidth="1.25"
                    />
                  )}
                  {area.rectArea > 0 && (
                    <text x={(x1 + x2) / 2} y={(yBase + yZero) / 2 + 4} textAnchor="middle" fill="var(--calm-heading)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                      Rect {area.rectArea.toFixed(1)} m
                    </text>
                  )}
                  {area.triArea > 0 && (
                    <text x={(x1 + x2) / 2} y={(yBase + Math.min(y1, y2)) / 2 + 8} textAnchor="middle" fill="var(--calm-heading)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                      Tri {area.triArea.toFixed(1)} m
                    </text>
                  )}
                </g>
              )}

              {/* Axes */}
              <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + PLOT_H} stroke="var(--calm-plot-axis)" strokeWidth="1.5" />
              <line x1={PAD.left} y1={PAD.top + PLOT_H} x2={PAD.left + PLOT_W} y2={PAD.top + PLOT_H} stroke="var(--calm-plot-axis)" strokeWidth="1.5" />

              <text x={16} y={PAD.top + PLOT_H / 2} textAnchor="middle" transform={`rotate(-90 16 ${PAD.top + PLOT_H / 2})`} fill="var(--calm-plot-label)" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">
                Velocity (m/s)
              </text>
              <text x={PAD.left + PLOT_W / 2} y={SVG_H - 6} textAnchor="middle" fill="var(--calm-plot-label)" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">
                Time (s)
              </text>

              {/* Combined vs isolated velocity-time lines */}
              {isCombined ? (
                VT_COMBINED_STAGES.map((st) => {
                  const isActive = st.id === activeStage.id;
                  return (
                    <g key={st.id}>
                      <line
                        x1={toX(st.t1, tMax)}
                        y1={toY(st.v1, vMax)}
                        x2={toX(st.t2, tMax)}
                        y2={toY(st.v2, vMax)}
                        stroke={isActive ? 'var(--calm-alert)' : 'var(--calm-plot-trace)'}
                        strokeWidth={isActive ? '3.75' : '2.25'}
                        strokeLinecap="round"
                      />
                      <line
                        x1={toX(st.t1, tMax)}
                        y1={toY(st.v1, vMax)}
                        x2={toX(st.t2, tMax)}
                        y2={toY(st.v2, vMax)}
                        stroke="transparent"
                        strokeWidth="18"
                        className="cursor-pointer"
                        onMouseEnter={() => setHighlightedStageId(st.id)}
                        onClick={() => setHighlightedStageId(st.id)}
                      />
                    </g>
                  );
                })
              ) : (
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--calm-alert)" strokeWidth="3.5" strokeLinecap="round" />
              )}

              {/* Gradient rise/run triangle in Gradient mode when sloped */}
              {readMode === 'gradient' && seg.v1 !== seg.v2 && (
                <g aria-hidden="true">
                  <line x1={x1} y1={y1} x2={x2} y2={y1} stroke="var(--calm-alert)" strokeDasharray="5 4" strokeWidth="1.4" />
                  <line x1={x2} y1={y1} x2={x2} y2={y2} stroke="var(--calm-alert)" strokeDasharray="5 4" strokeWidth="1.4" />
                  <text x={(x1 + x2) / 2} y={y1 > PAD.top + PLOT_H - 18 ? y1 - 6 : y1 + 14} textAnchor="middle" fill="var(--calm-heading)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                    t = {(seg.t2 - seg.t1).toFixed(1)} s
                  </text>
                  <text x={x2 > SVG_W - 125 ? x2 - 8 : x2 + 8} y={(y1 + y2) / 2 + 4} textAnchor={x2 > SVG_W - 125 ? 'end' : 'start'} fill="var(--calm-heading)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                    v - u = {(seg.v2 - seg.v1).toFixed(1)} m/s
                  </text>
                </g>
              )}

              <circle cx={x1} cy={y1} r="4.5" fill="var(--calm-ground)" stroke="var(--calm-alert)" strokeWidth="2.25" />
              <circle cx={x2} cy={y2} r="4.5" fill="var(--calm-alert)" stroke="var(--calm-ground)" strokeWidth="1.5" />
            </svg>
          </div>

          <div className="mcd-info-col" aria-live="polite">
            <h3 className="mcd-sub-title">{isCombined ? `${activeStage.label}: ${activeStage.title}` : isolatedCase.title}</h3>

            {isCombined && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Highlight a combined velocity-time stage">
                {VT_COMBINED_STAGES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={st.id === activeStage.id}
                    onMouseEnter={() => setHighlightedStageId(st.id)}
                    onClick={() => setHighlightedStageId(st.id)}
                    className="mcd-chip-btn"
                  >
                    {st.label} ({st.title})
                  </button>
                ))}
              </div>
            )}

            {readMode === 'gradient' ? (
              <div className="mcd-formula-box" aria-label={seg.gradientFormula.ariaLabel}>
                <span className="mcd-formula-expr" aria-hidden="true">
                  <span>{seg.gradientFormula.lhs} =</span>
                  <span className="mcd-frac">
                    <span className="mcd-frac-num">{seg.gradientFormula.num}</span>
                    <span className="mcd-frac-den">{seg.gradientFormula.den}</span>
                  </span>
                  <span>=</span>
                  <strong style={{ color: 'var(--calm-alert)' }}>{seg.gradientFormula.result}</strong>
                </span>
              </div>
            ) : (
              <div className="mcd-formula-box">
                <span className="mcd-formula-expr">
                  {area.rectArea > 0 && area.triArea > 0 ? (
                    <span>
                      s = {area.rectArea.toFixed(1)} m + {area.triArea.toFixed(1)} m ={' '}
                      <strong style={{ color: 'var(--calm-cta)' }}>{area.totalArea.toFixed(1)} m</strong>
                    </span>
                  ) : (
                    <span>
                      s = <strong style={{ color: 'var(--calm-cta)' }}>{area.totalArea.toFixed(1)} m</strong>
                    </span>
                  )}
                </span>
              </div>
            )}

            <p className="m-0 text-sm" style={{ color: 'var(--calm-body)' }}>
              {isCombined
                ? readMode === 'area'
                  ? `${activeStage.areaSummary}. Full 0 to 10 s total distance = 16.0 + 32.0 + 8.0 = 56.0 m.`
                  : `Stage acceleration is ${activeStage.accel.toFixed(1)} m/s² from ${activeStage.label}.`
                : readMode === 'area'
                  ? isolatedCase.areaNote
                  : isolatedCase.gradientNote}
            </p>

            <details className="mcd-details">
              <summary>View velocity-time data table</summary>
              <table className="mcd-table">
                <caption>{isCombined ? 'Combined cyclist velocity-time stages' : isolatedCase.title}</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Velocity</th>
                    <th scope="col">Distance (Area)</th>
                  </tr>
                </thead>
                <tbody>
                  {isCombined ? (
                    VT_COMBINED_STAGES.map((st) => {
                      const stArea = computeVtSegmentArea(st.t1, st.t2, st.v1, st.v2);
                      return (
                        <tr key={st.id}>
                          <th scope="row" className="font-mono font-normal">{st.label}</th>
                          <td className="font-mono">{st.v1} to {st.v2} m/s</td>
                          <td className="font-mono">{stArea.totalArea.toFixed(1)} m</td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <th scope="row" className="font-mono font-normal">{isolatedCase.t1} to {isolatedCase.t2} s</th>
                      <td className="font-mono">{isolatedCase.v1} to {isolatedCase.v2} m/s</td>
                      <td className="font-mono">{area.totalArea.toFixed(1)} m</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </details>
          </div>
        </div>
      </div>
    </section>
  );
}
