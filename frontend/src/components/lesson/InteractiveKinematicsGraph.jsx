import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Play,
  Pause,
  RotateCcw,
  Ruler,
  Layers,
  Sparkles,
  CheckCircle2,
  GitCompare,
} from 'lucide-react';
import {
  CHAPTER1_GRAPH_PRESETS,
  clamp,
  roundTo,
  evaluatePiecewise,
  evaluatePiecewiseGradient,
  integratePiecewiseVT,
  sampleDTFromVT,
  computeCaliperGradient,
  computeVTAreaDecomposition,
  evaluateMotionStoryMatches,
  buildSafeInteractiveState,
  buildCleanAxisTicks,
} from '../../lib/kinematicsMath';

const SVG_W = 580;
const SVG_H = 228;
const PAD = { left: 50, right: 24, top: 18, bottom: 42 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function makeScales(tMax, yMax) {
  const xOf = (t) => PAD.left + (clamp(t, 0, tMax) / tMax) * PLOT_W;
  const yOf = (y) => PAD.top + PLOT_H - (clamp(y, 0, yMax) / yMax) * PLOT_H;
  const tFromClientX = (svgEl, clientX) => {
    if (!svgEl) return 0;
    const rect = svgEl.getBoundingClientRect();
    if (!rect.width) return 0;
    const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
    return clamp(((svgX - PAD.left) / PLOT_W) * tMax, 0, tMax);
  };
  return { xOf, yOf, tFromClientX };
}

export default function InteractiveKinematicsGraph({
  block,
  isTeacherMode = false,
  calmVariant = false,
  onSyncTutor,
}) {
  const blockIndex = block?.block_index || 1;
  const preset = CHAPTER1_GRAPH_PRESETS[blockIndex] || CHAPTER1_GRAPH_PRESETS[1];
  const isBlock1CalmDtOnly = calmVariant && blockIndex === 1;

  const [graphMode, setGraphMode] = useState(preset.defaultGraphMode);
  const activeGraphMode = isBlock1CalmDtOnly ? 'd-t' : graphMode;
  const [currentTime, setCurrentTime] = useState(() =>
    roundTo(((preset.defaultCaliper?.t1 ?? 0) + (preset.defaultCaliper?.t2 ?? 0)) / 2, 1)
  );
  const [isPlaying, setIsPlaying] = useState(false);

  // Gradient calipers state
  const [showCalipers, setShowCalipers] = useState(true);
  const [caliperT1, setCaliperT1] = useState(preset.defaultCaliper?.t1 ?? 0);
  const [caliperT2, setCaliperT2] = useState(preset.defaultCaliper?.t2 ?? preset.tMax);

  // Shaded v-t area state
  const [showArea, setShowArea] = useState(Boolean(preset.allowAreaShading));
  const [areaStart, setAreaStart] = useState(preset.defaultAreaRange?.tStart ?? 0);
  const [areaEnd, setAreaEnd] = useState(preset.defaultAreaRange?.tEnd ?? preset.tMax);

  // Drag-to-match motion story state
  const [storyAssignments, setStoryAssignments] = useState({});
  const [selectedStoryId, setSelectedStoryId] = useState(null);
  const [storyAttempts, setStoryAttempts] = useState(0);

  const dragTargetRef = useRef(null); // { kind: 'caliper1'|'caliper2'|'area1'|'area2'|'scrubber', plotKey }
  const rafRef = useRef(null);
  const lastTsRef = useRef(null);

  // Physics-damped smooth playback loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
      return;
    }
    const tick = (ts) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dt = (ts - lastTsRef.current) / 1000;
      lastTsRef.current = ts;
      setCurrentTime((prev) => {
        const next = prev + dt * (preset.tMax / 6);
        if (next >= preset.tMax) {
          setIsPlaying(false);
          return preset.tMax;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, preset.tMax]);

  // Derive synchronized d-t curve when preset defines v-t directly
  const dtSeries = useMemo(() => {
    if (preset.dtPoints) return preset.dtPoints;
    return sampleDTFromVT(preset.vtPoints, 48, 0);
  }, [preset]);

  const vtSeries = preset.vtPoints;

  const currentDistance = useMemo(() => {
    if (preset.dtPoints) return evaluatePiecewise(preset.dtPoints, currentTime);
    return integratePiecewiseVT(preset.vtPoints, currentTime, 0);
  }, [preset, currentTime]);

  const currentVelocity = useMemo(() => {
    if (preset.dtPoints) return evaluatePiecewiseGradient(preset.dtPoints, currentTime);
    return evaluatePiecewise(preset.vtPoints, currentTime);
  }, [preset, currentTime]);

  const currentAccel = useMemo(() => {
    if (preset.dtPoints) return 0;
    return evaluatePiecewiseGradient(preset.vtPoints, currentTime);
  }, [preset, currentTime]);

  // Caliper operates on the active primary graph (d-t when activeGraphMode==='d-t', otherwise v-t)
  const caliperOnVT = activeGraphMode === 'v-t' || (activeGraphMode === 'synced' && !preset.dtPoints);
  const caliperValueAt = useCallback(
    (t, side = 'left') => {
      if (caliperOnVT) return evaluatePiecewise(vtSeries, t, { side });
      return preset.dtPoints
        ? evaluatePiecewise(preset.dtPoints, t)
        : integratePiecewiseVT(vtSeries, t, 0);
    },
    [caliperOnVT, vtSeries, preset.dtPoints]
  );

  const caliperData = useMemo(() => {
    const tLow = Math.min(caliperT1, caliperT2);
    const tHigh = Math.max(caliperT1, caliperT2);
    return computeCaliperGradient(
      { t: tLow, y: caliperValueAt(tLow, 'right') },
      { t: tHigh, y: caliperValueAt(tHigh, 'left') }
    );
  }, [caliperT1, caliperT2, caliperValueAt]);

  const areaData = useMemo(
    () => computeVTAreaDecomposition(vtSeries, areaStart, areaEnd),
    [vtSeries, areaStart, areaEnd]
  );

  const storyResult = useMemo(
    () => evaluateMotionStoryMatches(storyAssignments, preset.motionStory?.segments || []),
    [storyAssignments, preset.motionStory]
  );

  const dtScales = useMemo(() => makeScales(preset.tMax, preset.dMax), [preset.tMax, preset.dMax]);
  const vtScales = useMemo(() => makeScales(preset.tMax, preset.vMax), [preset.tMax, preset.vMax]);
  const tTicks = useMemo(() => buildCleanAxisTicks(preset.tMax, 5), [preset.tMax]);
  const dTicks = useMemo(() => buildCleanAxisTicks(preset.dMax, 4), [preset.dMax]);
  const vTicks = useMemo(() => buildCleanAxisTicks(preset.vMax, preset.vMax === 3 ? 6 : 4), [preset.vMax]);

  const snapTime = useCallback(
    (rawT) => {
      const step = preset.tMax <= 5 ? 0.1 : 0.25;
      return roundTo(clamp(Math.round(rawT / step) * step, 0, preset.tMax), 2);
    },
    [preset.tMax]
  );

  const startHandleDrag = (kind, plotKey) => (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    setIsPlaying(false);
    dragTargetRef.current = { kind, plotKey };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleSvgPointerMove = (plotKey, scales) => (e) => {
    const active = dragTargetRef.current;
    if (!active || active.plotKey !== plotKey) return;
    const t = snapTime(scales.tFromClientX(e.currentTarget, e.clientX));
    if (active.kind === 'caliper1') setCaliperT1(t);
    else if (active.kind === 'caliper2') setCaliperT2(t);
    else if (active.kind === 'area1') setAreaStart(t);
    else if (active.kind === 'area2') setAreaEnd(t);
    else if (active.kind === 'scrubber') setCurrentTime(t);
  };

  const stopHandleDrag = () => {
    dragTargetRef.current = null;
  };

  const emitTutorSync = useCallback(
    (focusKind = 'graph', extra = {}) => {
      if (!onSyncTutor) return;

      const resolvedFormula =
        focusKind === 'area'
          ? 'ch1.vt_area'
          : caliperOnVT
            ? 'ch1.vt_gradient'
            : preset.formulaRef;

      const graphPayload = {
        graphType: activeGraphMode,
        t: roundTo(currentTime, 2),
        ...(showCalipers
          ? {
              caliper: {
                p1: caliperData.p1,
                p2: caliperData.p2,
              },
            }
          : {}),
        ...(showArea && activeGraphMode !== 'd-t'
          ? {
              shadedArea: {
                tStart: areaData.tStart,
                tEnd: areaData.tEnd,
                area: areaData.totalArea,
                shape: areaData.shape,
              },
            }
          : {}),
        ...(extra.motionStory ? { motionStory: extra.motionStory } : {}),
      };

      const telemetry = buildSafeInteractiveState({
        blockId: block?.id || null,
        blockSlug: block?.slug || null,
        specRefs: block?.spec_refs || preset.specRefs,
        mode: 'graph',
        formulaRef: resolvedFormula,
        graph: graphPayload,
      });

      let label = `${activeGraphMode.toUpperCase()} Graph · t = ${roundTo(currentTime, 1)} s`;
      let detail = `Position ${roundTo(currentDistance, 1)} m · Speed ${roundTo(currentVelocity, 1)} m/s`;
      if (focusKind === 'caliper' && caliperData.isValid) {
        const unit = caliperOnVT ? 'm/s²' : 'm/s';
        label = `${caliperOnVT ? 'v-t' : 'd-t'} Gradient Caliper · ${caliperData.gradient} ${unit}`;
        detail = `Measured from t = ${caliperData.p1.t} s to ${caliperData.p2.t} s (${caliperOnVT ? 'v - u' : 's'} = ${caliperData.deltaY} ${caliperOnVT ? 'm/s' : 'm'}, t = ${caliperData.deltaT} s).`;
      } else if (focusKind === 'area') {
        label = `v-t Shaded Area · ${areaData.totalArea} m`;
        detail = `Shaded from ${areaData.tStart} s to ${areaData.tEnd} s (Rectangle ${areaData.rectangleArea} m + Triangle ${areaData.triangleArea} m).`;
      } else if (focusKind === 'point' && extra.point) {
        label = `${extra.point.label || 'Graph Point'} (${extra.point.t} s, ${extra.point.y} ${extra.unit})`;
        detail = `Inspecting ${extra.graphLabel} at t = ${extra.point.t} s.`;
      }

      onSyncTutor(telemetry, {
        label,
        teacherLabel: `${label} · Spec ${(block?.spec_refs || preset.specRefs).join('–')}`,
        detail,
        formulaRef: resolvedFormula,
        specRef: (block?.spec_refs || preset.specRefs).join('–'),
        suggestedPrompt: extra.suggestedPrompt || null,
      });
    },
    [
      onSyncTutor,
      block,
      preset,
      activeGraphMode,
      currentTime,
      currentDistance,
      currentVelocity,
      showCalipers,
      caliperOnVT,
      caliperData,
      showArea,
      areaData,
    ]
  );

  const assignStoryToSegment = (segmentId, storyId) => {
    if (!storyId) return;
    setStoryAssignments((prev) => ({ ...prev, [segmentId]: storyId }));
    setStoryAttempts((n) => n + 1);
    setSelectedStoryId(null);
  };

  const trackPct = clamp((currentDistance / Math.max(1, preset.dMax)) * 100, 0, 100);
  const dtPolyline = dtSeries.map((pt) => `${dtScales.xOf(pt.t)},${dtScales.yOf(pt.y)}`).join(' ');
  const vtPolyline = vtSeries.map((pt) => `${vtScales.xOf(pt.t)},${vtScales.yOf(pt.y)}`).join(' ');

  const renderGraphSvg = (type) => {
    const isVT = type === 'v-t';
    const scales = isVT ? vtScales : dtScales;
    const yTicks = isVT ? vTicks : dTicks;
    const yUnit = isVT ? 'm/s' : 'm';
    const yAxisTitle = isVT ? 'Velocity (m/s)' : 'Distance (m)';
    const traceColor = isVT ? 'var(--calm-alert, #FF6B35)' : 'var(--calm-cta, #00D4AA)';
    const polyline = isVT ? vtPolyline : dtPolyline;
    const clickableVertices = isVT ? vtSeries : preset.dtPoints || [];
    const currentY = isVT ? currentVelocity : currentDistance;
    const showCalipersHere = showCalipers && (isVT === caliperOnVT);
    const showAreaHere = isVT && showArea;

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11.5px] font-studio-mono text-[#8A8F98]">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: traceColor }} />
            <span className="text-[#F5F5F5]">{isVT ? 'Velocity-Time (v-t)' : 'Distance-Time (d-t)'}</span>
          </span>
          <span className="tabular-nums text-[#9CA3AF]">
            t = {currentTime.toFixed(1)} s · {isVT ? `v = ${currentVelocity.toFixed(1)} m/s` : `s = ${currentDistance.toFixed(1)} m`}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-label={`Interactive ${isVT ? 'velocity-time' : 'distance-time'} oscilloscope graph`}
          onPointerMove={handleSvgPointerMove(type, scales)}
          onPointerUp={stopHandleDrag}
          onPointerCancel={stopHandleDrag}
          onClick={(e) => {
            const t = snapTime(scales.tFromClientX(e.currentTarget, e.clientX));
            setIsPlaying(false);
            setCurrentTime(t);
          }}
          className={`w-full h-auto bg-[#050505] border border-white/[0.08] rounded-md touch-none cursor-crosshair select-none ${calmVariant ? 'max-h-[176px]' : ''}`}
        >
          {/* Vertical Gridlines */}
          {tTicks.map((tv) => (
            <g key={`xt-${tv}`}>
              <line
                x1={scales.xOf(tv)}
                y1={PAD.top}
                x2={scales.xOf(tv)}
                y2={PAD.top + PLOT_H}
                stroke="var(--calm-plot-grid, rgba(255,255,255,0.06))"
                strokeWidth="1"
              />
              <text
                x={scales.xOf(tv)}
                y={PAD.top + PLOT_H + 14}
                textAnchor="middle"
                fill="var(--calm-plot-label, #6B7280)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {tv} s
              </text>
            </g>
          ))}

          {/* Horizontal Gridlines */}
          {yTicks.map((yv) => (
            <g key={`yt-${yv}`}>
              <line
                x1={PAD.left}
                y1={scales.yOf(yv)}
                x2={PAD.left + PLOT_W}
                y2={scales.yOf(yv)}
                stroke="var(--calm-plot-grid, rgba(255,255,255,0.06))"
                strokeWidth="1"
              />
              <text
                x={PAD.left - 8}
                y={scales.yOf(yv) + 3}
                textAnchor="end"
                fill="var(--calm-plot-label, #6B7280)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {yv}
              </text>
            </g>
          ))}

          {/* Axis Labels (Y-axis + X-axis "Time (s)") */}
          <text x={14} y={PAD.top + PLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${PAD.top + PLOT_H / 2})`} fill="var(--calm-plot-label, #6B7280)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
            {yAxisTitle}
          </text>
          <text x={PAD.left + PLOT_W / 2} y={SVG_H - 5} textAnchor="middle" fill="var(--calm-plot-label, #6B7280)" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
            Time (s)
          </text>

          {/* Shaded v-t Area Decomposition (Rectangle + Triangle) */}
          {showAreaHere &&
            areaData.pieces.map((piece, idx) => {
              const x1 = scales.xOf(piece.tStart);
              const x2 = scales.xOf(piece.tEnd);
              const yZero = scales.yOf(0);
              const yBase = scales.yOf(piece.vBase);
              const yStart = scales.yOf(piece.vStart);
              const yEnd = scales.yOf(piece.vEnd);

              return (
                <g key={`area-${idx}`}>
                  {piece.rectangleArea > 0 && (
                    <rect
                      x={x1}
                      y={yBase}
                      width={Math.max(0, x2 - x1)}
                      height={Math.max(0, yZero - yBase)}
                      fill="var(--calm-cta, #00D4AA)"
                      fillOpacity="0.16"
                      stroke="var(--calm-cta, #00D4AA)"
                      strokeOpacity="0.35"
                      strokeWidth="1"
                    />
                  )}
                  {piece.triangleArea > 0 && (
                    <polygon
                      points={`${x1},${yBase} ${x1},${yStart} ${x2},${yEnd} ${x2},${yBase}`}
                      fill="var(--calm-tertiary, #6C5CE7)"
                      fillOpacity="0.24"
                      stroke="var(--calm-tertiary, #6C5CE7)"
                      strokeOpacity="0.5"
                      strokeWidth="1"
                    />
                  )}
                </g>
              );
            })}

          {/* Axes */}
          <line
            x1={PAD.left}
            y1={PAD.top}
            x2={PAD.left}
            y2={PAD.top + PLOT_H}
            stroke="var(--calm-plot-axis, rgba(255,255,255,0.25))"
            strokeWidth="1.2"
          />
          <line
            x1={PAD.left}
            y1={PAD.top + PLOT_H}
            x2={PAD.left + PLOT_W}
            y2={PAD.top + PLOT_H}
            stroke="var(--calm-plot-axis, rgba(255,255,255,0.25))"
            strokeWidth="1.2"
          />

          {/* Oscilloscope Trace */}
          <polyline
            fill="none"
            stroke={traceColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polyline}
          />

          {/* Gradient Caliper Rise/Run Right Triangle */}
          {showCalipersHere && caliperData.isValid && (() => {
            const cx1 = scales.xOf(caliperData.p1.t);
            const cy1 = scales.yOf(caliperData.p1.y);
            const cx2 = scales.xOf(caliperData.p2.t);
            const cy2 = scales.yOf(caliperData.p2.y);
            const flipRiseLeft = cx2 > SVG_W - 115;
            const runLabelY = cy1 > PAD.top + PLOT_H - 18 ? cy1 - 6 : cy1 + 14;
            return (
              <g>
                <line x1={cx1} y1={cy1} x2={cx2} y2={cy1} stroke="var(--calm-alert, #FF6B35)" strokeDasharray="4 3" strokeWidth="1.4" />
                <line x1={cx2} y1={cy1} x2={cx2} y2={cy2} stroke="var(--calm-alert, #FF6B35)" strokeDasharray="4 3" strokeWidth="1.4" />
                <text x={(cx1 + cx2) / 2} y={runLabelY} textAnchor="middle" fill="var(--calm-alert, #FF6B35)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  time = {caliperData.deltaT} s
                </text>
                <text x={flipRiseLeft ? cx2 - 8 : cx2 + 8} y={(cy1 + cy2) / 2} textAnchor={flipRiseLeft ? 'end' : 'start'} fill="var(--calm-alert, #FF6B35)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  {isVT ? 'v − u' : 's'} = {caliperData.deltaY} {yUnit}
                </text>
              </g>
            );
          })()}

          {/* Synchronized Time Playhead */}
          <line
            x1={scales.xOf(currentTime)}
            y1={PAD.top}
            x2={scales.xOf(currentTime)}
            y2={PAD.top + PLOT_H}
            stroke="var(--calm-plot-axis, #F5F5F5)"
            strokeOpacity="0.45"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
          <circle
            cx={scales.xOf(currentTime)}
            cy={scales.yOf(currentY)}
            r="5"
            fill={traceColor}
            stroke="var(--calm-ground, #050505)"
            strokeWidth="1.5"
          />

          {/* Clickable Key Vertices (Click to inspect & sync Tutor) */}
          {clickableVertices.map((pt, i) => (
            <g
              key={pt.id || `${type}-pt-${i}`}
              role="button"
              tabIndex={0}
              aria-label={`Inspect point at ${pt.t} seconds, ${pt.y} ${yUnit}`}
              onClick={(e) => {
                e.stopPropagation();
                setIsPlaying(false);
                setCurrentTime(pt.t);
                emitTutorSync('point', {
                  point: pt,
                  unit: yUnit,
                  graphLabel: isVT ? 'velocity-time graph' : 'distance-time graph',
                  suggestedPrompt: `Help me interpret the point (${pt.t} s, ${pt.y} ${yUnit}) on this ${
                    isVT ? 'velocity-time' : 'distance-time'
                  } graph.`,
                });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCurrentTime(pt.t);
                  emitTutorSync('point', {
                    point: pt,
                    unit: yUnit,
                    graphLabel: isVT ? 'velocity-time graph' : 'distance-time graph',
                  });
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              <circle
                cx={scales.xOf(pt.t)}
                cy={scales.yOf(pt.y)}
                r="10"
                fill="transparent"
              />
              <circle
                cx={scales.xOf(pt.t)}
                cy={scales.yOf(pt.y)}
                r="4"
                fill="var(--calm-ground, #050505)"
                stroke={traceColor}
                strokeWidth="2"
              />
            </g>
          ))}

          {/* Draggable Caliper Handles */}
          {showCalipersHere &&
            [
              { kind: 'caliper1', t: caliperT1, label: 'P1', setT: setCaliperT1 },
              { kind: 'caliper2', t: caliperT2, label: 'P2', setT: setCaliperT2 },
            ].map((h) => {
              const cx = scales.xOf(h.t);
              const handleSide = h.t <= Math.min(caliperT1, caliperT2) ? 'right' : 'left';
              const cy = scales.yOf(caliperValueAt(h.t, handleSide));
              return (
                <g
                  key={h.kind}
                  role="slider"
                  tabIndex={0}
                  aria-label={`Gradient caliper handle ${h.label} at ${h.t} seconds`}
                  aria-valuemin={0}
                  aria-valuemax={preset.tMax}
                  aria-valuenow={h.t}
                  onPointerDown={startHandleDrag(h.kind, type)}
                  onKeyDown={(e) => {
                    const step = preset.tMax <= 5 ? 0.25 : 0.5;
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      h.setT((v) => clamp(roundTo(v + step, 2), 0, preset.tMax));
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      h.setT((v) => clamp(roundTo(v - step, 2), 0, preset.tMax));
                    }
                  }}
                  className="cursor-ew-resize focus:outline-none"
                >
                  <circle cx={cx} cy={cy} r="12" fill="var(--calm-alert, #FF6B35)" fillOpacity="0.14" />
                  <circle cx={cx} cy={cy} r="5.5" fill="var(--calm-alert, #FF6B35)" stroke="var(--calm-ground, #050505)" strokeWidth="1.5" />
                  <text x={cx} y={Math.max(14, cy - 11)} textAnchor="middle" fill="var(--calm-alert, #FF6B35)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                    {h.label}
                  </text>
                </g>
              );
            })}

          {/* Draggable Shaded Area Boundary Handles on Time Axis */}
          {showAreaHere &&
            [
              { kind: 'area1', t: areaStart, label: 'A', setT: setAreaStart },
              { kind: 'area2', t: areaEnd, label: 'B', setT: setAreaEnd },
            ].map((h) => {
              const hx = scales.xOf(h.t);
              const hy = PAD.top + PLOT_H;
              return (
                <g
                  key={h.kind}
                  role="slider"
                  tabIndex={0}
                  aria-label={`Shaded area boundary ${h.label} at ${h.t} seconds`}
                  aria-valuemin={0}
                  aria-valuemax={preset.tMax}
                  aria-valuenow={h.t}
                  onPointerDown={startHandleDrag(h.kind, type)}
                  onKeyDown={(e) => {
                    const step = preset.tMax <= 5 ? 0.25 : 0.5;
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      h.setT((v) => clamp(roundTo(v + step, 2), 0, preset.tMax));
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      h.setT((v) => clamp(roundTo(v - step, 2), 0, preset.tMax));
                    }
                  }}
                  className="cursor-ew-resize focus:outline-none"
                >
                  <line x1={hx} y1={PAD.top} x2={hx} y2={hy} stroke="var(--calm-tertiary, #6C5CE7)" strokeWidth="1.2" strokeDasharray="2 2" />
                  <rect x={hx - 6} y={hy - 7} width="12" height="14" rx="3" fill="var(--calm-tertiary, #6C5CE7)" stroke="var(--calm-ground, #050505)" strokeWidth="1.2" />
                </g>
              );
            })}
        </svg>
      </div>
    );
  };

  return (
    <section
      aria-label={preset.title}
      className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
    >
      {/* Header & Mode Controls */}
      <div className={`${calmVariant ? 'px-3.5 py-2' : 'px-4 py-3'} border-b border-white/[0.08] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2`}>
        <div>
          <h3 className="font-studio-display text-[15px] font-medium text-[#F5F5F5]">
            {preset.title}
          </h3>
          {!calmVariant && (
            <p className="text-[12.5px] text-[#9CA3AF] mt-0.5">{preset.subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Graph Mode Switcher (hidden on Block 1 calmVariant: d-t only) */}
          {preset.allowSyncedToggle && !isBlock1CalmDtOnly && (
            <div className="flex items-center bg-[#050505] border border-white/[0.08] rounded-md p-0.5 text-[11.5px]">
              {[
                { id: 'd-t', label: 'd-t' },
                { id: 'v-t', label: 'v-t' },
                { id: 'synced', label: 'Synced' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setGraphMode(m.id)}
                  className={[
                    'px-2 py-1 rounded font-studio-mono transition-colors duration-150',
                    activeGraphMode === m.id
                      ? 'bg-[#141414] text-[#00D4AA]'
                      : 'text-[#8A8F98] hover:text-[#F5F5F5]',
                  ].join(' ')}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {/* Caliper Toggle */}
          <button
            type="button"
            onClick={() => setShowCalipers((prev) => !prev)}
            aria-pressed={showCalipers}
            className={[
              'h-7 px-2 rounded-md border text-[11.5px] font-medium flex items-center gap-1.5 transition-colors duration-150',
              showCalipers
                ? 'bg-[#FF6B35]/10 text-[#FF6B35] border-[#FF6B35]/35'
                : 'bg-[#141414] text-[#8A8F98] border-white/[0.08] hover:text-[#F5F5F5]',
            ].join(' ')}
          >
            <Ruler className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Calipers</span>
          </button>

          {/* Shaded Area Toggle (when v-t is visible; hidden on Block 1 calmVariant) */}
          {activeGraphMode !== 'd-t' && !isBlock1CalmDtOnly && (
            <button
              type="button"
              onClick={() => setShowArea((prev) => !prev)}
              aria-pressed={showArea}
              className={[
                'h-7 px-2 rounded-md border text-[11.5px] font-medium flex items-center gap-1.5 transition-colors duration-150',
                showArea
                  ? 'bg-[#6C5CE7]/15 text-[#A79BFF] border-[#6C5CE7]/40'
                  : 'bg-[#141414] text-[#8A8F98] border-white/[0.08] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Area</span>
            </button>
          )}

          {/* Sync Current Graph State to Tutor (hidden on calmVariant: single bottom-right floating pill) */}
          {!calmVariant && (
            <button
              type="button"
              onClick={() => emitTutorSync(showArea && activeGraphMode !== 'd-t' ? 'area' : 'caliper')}
              className="h-7 px-2.5 rounded-md bg-[#00D4AA]/12 border border-[#00D4AA]/35 hover:bg-[#00D4AA]/20 text-[#00D4AA] text-[11.5px] font-medium flex items-center gap-1.5 transition-colors duration-150"
            >
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Ask Tutor</span>
            </button>
          )}
        </div>
      </div>

      <div className={calmVariant ? 'p-2.5 space-y-2' : 'p-4 space-y-4'}>
        {/* Synchronized 1D Motion Track + Time Scrubber */}
        <div className={`${calmVariant ? 'px-2.5 py-2 space-y-1.5' : 'p-3.5 space-y-3'} rounded-md bg-[#050505] border border-white/[0.08]`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (currentTime >= preset.tMax - 0.05) setCurrentTime(0);
                  setIsPlaying((p) => !p);
                }}
                aria-label={isPlaying ? 'Pause motion playback' : 'Play motion playback'}
                className="h-7 px-2.5 rounded-md bg-[#141414] border border-white/[0.1] hover:border-[#00D4AA]/40 text-xs font-medium text-[#F5F5F5] flex items-center gap-1.5 transition-colors"
              >
                {isPlaying ? <Pause className="w-3 h-3 text-[#00D4AA]" /> : <Play className="w-3 h-3 text-[#00D4AA]" />}
                <span>{isPlaying ? 'Pause' : 'Play 1D Track'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime(0);
                }}
                aria-label="Reset time to zero"
                className="w-7 h-7 rounded-md bg-[#141414] border border-white/[0.08] hover:border-white/[0.18] text-[#9CA3AF] hover:text-[#F5F5F5] flex items-center justify-center transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 font-studio-mono tabular-nums text-[11.5px]">
              <span className="text-[#9CA3AF]">
                t = <strong className="text-[#F5F5F5] font-medium">{currentTime.toFixed(1)} s</strong>
              </span>
              <span className="text-[#9CA3AF]">
                s = <strong className="text-[#00D4AA] font-medium">{currentDistance.toFixed(1)} m</strong>
              </span>
              <span className="text-[#9CA3AF]">
                v = <strong className="text-[#FF6B35] font-medium">{currentVelocity.toFixed(1)} m/s</strong>
              </span>
              {!preset.dtPoints && (
                <span className="text-[#9CA3AF]">
                  a = <strong className="text-[#A79BFF] font-medium">{currentAccel.toFixed(2)} m/s²</strong>
                </span>
              )}
            </div>
          </div>

            {/* 1D Track Ruler (badge floats cleanly above dot so it never overlaps dot or 6 m tick) */}
            <div className={calmVariant ? 'relative pt-6 pb-0.5 px-2' : 'relative pt-6 pb-1 px-2'}>
              <div className="h-[3px] w-full bg-[#1F1F1F] rounded-full relative">
                <div className="h-full bg-[#00D4AA]/50 rounded-full" style={{ width: `${trackPct}%` }} />
                <div className="absolute top-1/2 -translate-x-1/2" style={{ left: `${trackPct}%` }}>
                  <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#00D4AA] text-[#050505] font-studio-mono text-[10px] font-semibold leading-none whitespace-nowrap">
                    {currentDistance.toFixed(1)} m
                  </div>
                  <div className="-translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#00D4AA] border-2 border-[#050505]" />
                </div>
              </div>
              <div className="flex justify-between font-studio-mono text-[10px] text-[#6B7280] mt-2.5">
                <span>0 m</span>
                <span>{roundTo(preset.dMax / 2, 0)} m</span>
                <span>{preset.dMax} m</span>
              </div>
            </div>

          {/* Time Scrubber Input */}
          <div className="flex items-center gap-3">
            <label htmlFor={`time-scrubber-${preset.id}`} className="font-studio-mono text-[11px] text-[#6B7280] shrink-0">
              Time (s)
            </label>
            <input
              id={`time-scrubber-${preset.id}`}
              type="range"
              min={0}
              max={preset.tMax}
              step={preset.tMax <= 5 ? 0.1 : 0.2}
              value={currentTime}
              style={{ '--slider-pct': `${(currentTime / Math.max(0.01, preset.tMax)) * 100}%` }}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentTime(Number(e.target.value));
              }}
              className="flex-1 accent-[#00D4AA] cursor-pointer"
            />
          </div>
        </div>

        {/* SVG Oscilloscope Plots (vertical stack in Synced mode prevents cramped titles & orphaned units) */}
        {activeGraphMode === 'synced' ? (
          <div className="space-y-4">
            {renderGraphSvg('d-t')}
            {renderGraphSvg('v-t')}
          </div>
        ) : (
          renderGraphSvg(activeGraphMode)
        )}

        {/* Live Telemetry Readout Cards (Calipers & Area Decomposition) */}
        <div className={`grid grid-cols-1 ${showArea && activeGraphMode !== 'd-t' ? 'md:grid-cols-2' : ''} gap-3`}>
          {showCalipers && (
            <div className={`${calmVariant ? 'px-3 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1' : 'p-3.5 space-y-2'} rounded-md bg-[#050505] border border-[#FF6B35]/25`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#FF6B35]">
                  Gradient Calipers ({caliperOnVT ? 'Acceleration' : 'Speed'})
                </span>
                {!calmVariant && (
                  <button
                    type="button"
                    onClick={() => emitTutorSync('caliper')}
                    className="text-[11px] font-studio-mono text-[#9CA3AF] hover:text-[#00D4AA] transition-colors"
                  >
                    Ask Tutor →
                  </button>
                )}
              </div>
              {caliperData.isValid ? (
                <div className="text-[14px] text-[#F5F5F5] [&>p]:m-0">
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {caliperOnVT
                      ? `$a = \\dfrac{v - u}{t} = \\dfrac{${caliperData.deltaY}}{${caliperData.deltaT}} = ${caliperData.gradient}\\text{ m/s}^2$`
                      : `$v = \\dfrac{s}{t} = \\dfrac{${caliperData.deltaY}}{${caliperData.deltaT}} = ${caliperData.gradient}\\text{ m/s}$`}
                  </ReactMarkdown>
                </div>
              ) : (
                <p className="text-[12.5px] text-[#9CA3AF] m-0">
                  Drag P1 and P2 apart to measure a non-zero time interval.
                </p>
              )}
              <p className="text-[11px] text-[#6B7280] m-0">
                Drag orange handles P1 &amp; P2 (or focus and use ← / → keys).
              </p>
            </div>
          )}

          {showArea && activeGraphMode !== 'd-t' && (
            <div className={`${calmVariant ? 'p-3 space-y-1.5' : 'p-3.5 space-y-2'} rounded-md bg-[#050505] border border-[#6C5CE7]/30`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#A79BFF]">
                  Area Under v-t Graph (Distance)
                </span>
                {!calmVariant && (
                  <button
                    type="button"
                    onClick={() => emitTutorSync('area')}
                    className="text-[11px] font-studio-mono text-[#9CA3AF] hover:text-[#00D4AA] transition-colors"
                  >
                    Ask Tutor →
                  </button>
                )}
              </div>
              <div className="font-studio-mono tabular-nums text-[13px] text-[#F5F5F5] flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[#00D4AA]">Rect {areaData.rectangleArea} m</span>
                <span className="text-[#6B7280]">+</span>
                <span className="text-[#A79BFF]">Tri {areaData.triangleArea} m</span>
                <span className="text-[#6B7280]">=</span>
                <strong className="text-[#F5F5F5]">{areaData.totalArea} m</strong>
              </div>
              <p className="text-[11.5px] text-[#6B7280] m-0">
                Total distance ({areaData.tStart} s to {areaData.tEnd} s). Drag purple handles A &amp; B along the time axis.
              </p>
            </div>
          )}
        </div>

        {/* Drag-to-Match Motion Story Challenge behind native <details>/<summary> to lower initial cognitive load */}
        {preset.motionStory && (
          <details className="studio-disclosure rounded-md bg-[#0A0A0A] border border-white/[0.08] overflow-hidden">
            <summary className={`${calmVariant ? 'px-3.5 py-2' : 'px-4 py-3'} hover:bg-[#141414] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60`}>
              <GitCompare className="w-4 h-4 text-[#00D4AA] shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span className="font-studio-display text-[13.5px] font-medium text-[#F5F5F5]">
                Match the Motion Story
              </span>
              <span className="ml-auto font-studio-mono tabular-nums text-[11px] text-[#9CA3AF]">
                {storyResult.matchedCount}/{storyResult.total} matched
              </span>
            </summary>

            <div className="p-4 pt-3 border-t border-white/[0.06] space-y-3">
              <p className="text-[12.5px] text-[#9CA3AF]">
                {preset.motionStory.prompt} Drag a description card onto a time segment, or click a card then click a segment.
              </p>

              {/* Draggable / Clickable Story Cards */}
              <div className="flex flex-wrap gap-2">
                {preset.motionStory.stories.map((story) => {
                  const isSelected = selectedStoryId === story.id;
                  return (
                    <button
                      key={story.id}
                      type="button"
                      draggable
                      aria-pressed={isSelected}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', story.id);
                        setSelectedStoryId(story.id);
                      }}
                      onClick={() => setSelectedStoryId((prev) => (prev === story.id ? null : story.id))}
                      className={[
                        'px-2.5 py-1.5 rounded-md border text-[12px] font-medium transition-colors duration-150 cursor-grab active:cursor-grabbing',
                        isSelected
                          ? 'bg-[#00D4AA]/15 text-[#00D4AA] border-[#00D4AA]/50'
                          : 'bg-[#141414] text-[#D1D5DB] border-white/[0.1] hover:border-white/[0.22]',
                      ].join(' ')}
                    >
                      {story.label}
                    </button>
                  );
                })}
              </div>

              {/* Drop Targets (Graph Segments — semantic sibling buttons, zero nested interactive controls) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {preset.motionStory.segments.map((seg) => {
                  const assignedId = storyAssignments[seg.id];
                  const assignedObj = preset.motionStory.stories.find((s) => s.id === assignedId);
                  const status = storyResult.bySegment[seg.id];
                  const isRight = assignedId && status?.isCorrect;
                  const isWrong = assignedId && !status?.isCorrect;

                  return (
                    <div
                      key={seg.id}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const droppedId = e.dataTransfer.getData('text/plain') || selectedStoryId;
                        assignStoryToSegment(seg.id, droppedId);
                      }}
                      className={[
                        'p-2.5 rounded-md border text-left transition-colors duration-150 space-y-1.5',
                        isRight
                          ? 'bg-[#22C55E]/[0.07] border-[#22C55E]/35'
                          : isWrong
                            ? 'bg-[#FF6B35]/[0.07] border-[#FF6B35]/35'
                            : selectedStoryId
                              ? 'bg-[#0D0D0D] border-[#00D4AA]/40 border-dashed'
                              : 'bg-[#050505] border-white/[0.08] hover:border-white/[0.18]',
                      ].join(' ')}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedStoryId) {
                            assignStoryToSegment(seg.id, selectedStoryId);
                          } else {
                            setCaliperT1(seg.tStart);
                            setCaliperT2(seg.tEnd);
                            setCurrentTime(seg.tStart);
                          }
                        }}
                        className="w-full text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60 rounded"
                      >
                        <div className="flex items-center justify-between gap-1 font-studio-mono text-[11px] text-[#9CA3AF] mb-1">
                          <span>{seg.label}</span>
                          {isRight && <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />}
                        </div>
                        <div className="text-[12px] text-[#F5F5F5] min-h-[20px]">
                          {assignedObj ? assignedObj.label : <span className="text-[#6B7280]">Drop or tap to assign</span>}
                        </div>
                      </button>

                      {isWrong && (
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#FF6B35]">
                          <span>Check the slope on this segment.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setCaliperT1(seg.tStart);
                              setCaliperT2(seg.tEnd);
                              emitTutorSync('caliper', {
                                motionStory: {
                                  storyId: preset.motionStory.storyId,
                                  matched: false,
                                  attempts: storyAttempts,
                                  selectedSegment: seg.id,
                                },
                                suggestedPrompt: `I matched segment ${seg.label} incorrectly. Can you give me a small hint about what the graph slope shows there?`,
                              });
                            }}
                            className="underline hover:text-[#F5F5F5]"
                          >
                            Hint
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {storyResult.allMatched && (
                <div className="px-3 py-2 rounded-md bg-[#22C55E]/10 border border-[#22C55E]/30 text-[12.5px] text-[#22C55E] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>All segments matched cleanly: every slope matches its motion story.</span>
                </div>
              )}
            </div>
          </details>
        )}

        {isTeacherMode && (
          <div className="pt-1 font-studio-mono text-[10.5px] text-[#6B7280] flex flex-wrap items-center gap-3">
            <span>preset: {preset.id}</span>
            <span>formula_ref: {preset.formulaRef}</span>
            <span>specs: {preset.specRefs.join(', ')}</span>
          </div>
        )}
      </div>
    </section>
  );
}
