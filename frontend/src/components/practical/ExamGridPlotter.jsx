import React, { useMemo, useState, useCallback, useRef } from 'react';
import { Check, RotateCcw, TrendingUp } from 'lucide-react';
import ScannableMarkdown from '../lesson/ScannableMarkdown';
import {
  selectExamScale,
  valueToSmallSquares,
  valueToPixel,
  pixelToValue,
  evaluateStudentPlot,
} from '../../lib/eduvleGraphMath';

const SVG_W = 564;
const SVG_H = 276;
const PAD = { left: 66, right: 18, top: 16, bottom: 38 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function formatAxisTick(value, majorStep) {
  if (!Number.isFinite(value)) return '0';
  if (majorStep >= 1) return value.toFixed(0);
  if (majorStep >= 0.1) return value.toFixed(1);
  return value.toFixed(2);
}

/**
 * Reusable, chapter-agnostic Edexcel Interactive Exam Graph Paper component (ARCH-01).
 *
 * - Automatic {1, 2, 5} x 10^m linear scaling (>= 50% grid coverage) with 5x5 major bold
 *   blocks and crisp minor small squares via `selectExamScale`.
 * - Live stacked `\dfrac` Master Plotting Equation readout via `ScannableMarkdown` (local KaTeX).
 * - SVG-locked `#FF6B35` anomaly tap rings (BUG-01) synced bidirectionally with any Results Table.
 * - Supports Edexcel +/-0.5 small-square grading with a +/-1.0 small-square tablet toggle.
 */
export default function ExamGridPlotter({
  xAxis = { label: 'Time / s', symbol: 't', unit: 's', min: 0, maxData: 1.5 },
  yAxis = { label: 'Distance / m', symbol: 's', unit: 'm', min: 0, maxData: 1.0 },
  dataPoints = [],
  anomalyPoints = [],
  bestFitPoints = [],
  highlightedKey = null,
  onHighlightPoint = null,
  onToggleAnomaly = null,
  compact = false,
  controlsPosition = 'top', // 'top' | 'bottom'
  ariaLabel = 'Interactive Edexcel exam graph paper grid',
}) {
  const svgRef = useRef(null);
  const [plottedPoints, setPlottedPoints] = useState([]);
  const [showBestFit, setShowBestFit] = useState(true);
  const [tabletTolerance, setTabletTolerance] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  );
  const [hoverCoord, setHoverCoord] = useState(null);
  const [checkResult, setCheckResult] = useState(null);

  const toleranceSmallSquares = tabletTolerance ? 1.0 : 0.5;

  // Compute max observed values across dataPoints, anomalyPoints, and bestFitPoints
  const xScale = useMemo(() => {
    const allX = [
      Number(xAxis.maxData) || 1.0,
      ...dataPoints.map((p) => Number(p.x) || 0),
      ...anomalyPoints.map((p) => Number(p.x) || 0),
      ...bestFitPoints.map((p) => Number(p.x) || 0),
    ];
    const maxVal = Math.max(...allX, 0.5);
    return selectExamScale(maxVal, {
      minValue: Number(xAxis.min) || 0,
      majorBlocks: 6,
      smallPerMajor: 5,
    });
  }, [xAxis.min, xAxis.maxData, dataPoints, anomalyPoints, bestFitPoints]);

  const yScale = useMemo(() => {
    const allY = [
      Number(yAxis.maxData) || 0.8,
      ...dataPoints.map((p) => Number(p.y) || 0),
      ...anomalyPoints.map((p) => Number(p.y) || 0),
      ...bestFitPoints.map((p) => Number(p.y) || 0),
    ];
    const maxVal = Math.max(...allY, 0.5);
    return selectExamScale(maxVal, {
      minValue: Number(yAxis.min) || 0,
      majorBlocks: 5,
      smallPerMajor: 5,
    });
  }, [yAxis.min, yAxis.maxData, dataPoints, anomalyPoints, bestFitPoints]);

  const toPxX = useCallback(
    (xVal) => valueToPixel(xVal, xScale.min, xScale.max, PAD.left, PLOT_W, false),
    [xScale.min, xScale.max]
  );

  const toPxY = useCallback(
    (yVal) => valueToPixel(yVal, yScale.min, yScale.max, PAD.top, PLOT_H, true),
    [yScale.min, yScale.max]
  );

  const hasAnyAnomaly = anomalyPoints.length > 0;
  const allAnomaliesCircled = hasAnyAnomaly && anomalyPoints.every((a) => Boolean(a.isExcluded));
  const evaluation = useMemo(
    () =>
      evaluateStudentPlot({
        plottedPoints,
        targets: dataPoints,
        xAxis: xScale,
        yAxis: yScale,
        toleranceSmallSquares,
        hasAnomaly: hasAnyAnomaly,
        anomalyCircled: allAnomaliesCircled,
      }),
    [plottedPoints, dataPoints, xScale, yScale, toleranceSmallSquares, hasAnyAnomaly, allAnomaliesCircled]
  );

  const bestFitPath = useMemo(() => {
    if (!showBestFit || bestFitPoints.length === 0) return '';
    return bestFitPoints
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toPxX(pt.x).toFixed(1)} ${toPxY(pt.y).toFixed(1)}`
      )
      .join(' ');
  }, [showBestFit, bestFitPoints, toPxX, toPxY]);

  const getSvgCoords = useCallback((clientX, clientY) => {
    const svgEl = svgRef.current;
    if (!svgEl) return null;
    const ctm = typeof svgEl.getScreenCTM === 'function' ? svgEl.getScreenCTM() : null;
    if (ctm && typeof ctm.inverse === 'function') {
      if (typeof DOMPoint !== 'undefined') {
        const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
        return { px: pt.x, py: pt.y };
      }
      if (typeof svgEl.createSVGPoint === 'function') {
        const pt = svgEl.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const mapped = pt.matrixTransform(ctm.inverse());
        return { px: mapped.x, py: mapped.y };
      }
    }
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scale = Math.min(rect.width / SVG_W, rect.height / SVG_H);
    const offsetX = (rect.width - SVG_W * scale) / 2;
    const offsetY = (rect.height - SVG_H * scale) / 2;
    return {
      px: (clientX - rect.left - offsetX) / scale,
      py: (clientY - rect.top - offsetY) / scale,
    };
  }, []);

  const updateCursorFromClient = useCallback(
    (clientX, clientY) => {
      const coords = getSvgCoords(clientX, clientY);
      if (!coords) return null;
      const { px, py } = coords;
      if (px < PAD.left || px > PAD.left + PLOT_W || py < PAD.top || py > PAD.top + PLOT_H) {
        setHoverCoord(null);
        return null;
      }
      const rawX = pixelToValue(px, xScale.min, xScale.max, PAD.left, PLOT_W, false);
      const rawY = pixelToValue(py, yScale.min, yScale.max, PAD.top, PLOT_H, true);
      const clampedX = Math.max(xScale.min, Math.min(xScale.max, rawX));
      const clampedY = Math.max(yScale.min, Math.min(yScale.max, rawY));
      const quantX = Number(clampedX.toFixed(2));
      const quantY = Number(clampedY.toFixed(2));
      const next = {
        x: quantX,
        y: quantY,
        nx: valueToSmallSquares(quantX, xScale.min, xScale.smallStep),
        ny: valueToSmallSquares(quantY, yScale.min, yScale.smallStep),
        px: toPxX(quantX),
        py: toPxY(quantY),
      };
      setHoverCoord((prev) => (prev && prev.x === next.x && prev.y === next.y ? prev : next));
      return { px, py, x: clampedX, y: clampedY };
    },
    [getSvgCoords, xScale, yScale, toPxX, toPxY]
  );

  const handlePointerMove = useCallback(
    (e) => {
      updateCursorFromClient(e.clientX, e.clientY);
    },
    [updateCursorFromClient]
  );

  const handleSvgClick = useCallback(
    (e) => {
      const hit = updateCursorFromClient(e.clientX, e.clientY);
      if (!hit) return;

      // Prioritize SVG-native anomaly hit targets (BUG-01)
      for (const anom of anomalyPoints) {
        const ax = toPxX(anom.x);
        const ay = toPxY(anom.y);
        if (Math.hypot(hit.px - ax, hit.py - ay) <= 20) {
          onHighlightPoint?.(anom.rowKey ?? anom.key);
          onToggleAnomaly?.(anom);
          setCheckResult(null);
          return;
        }
      }

      setPlottedPoints((prev) => [...prev, { x: hit.x, y: hit.y }]);
      setCheckResult(null);
    },
    [updateCursorFromClient, anomalyPoints, toPxX, toPxY, onHighlightPoint, onToggleAnomaly]
  );

  const handleCheckPlot = useCallback(() => {
    if (dataPoints.length === 0 && !hasAnyAnomaly) {
      setCheckResult({
        ok: false,
        text: 'Release the car to record at least one table row, then plot its cross on the exam grid.',
      });
      return;
    }
    if (plottedPoints.length === 0 && dataPoints.length > 0) {
      setCheckResult({
        ok: false,
        text: `AO3 Plot Check (0/${evaluation.totalMarks}): Tap the exam grid to plot crosses for your ${dataPoints.length} recorded row${dataPoints.length === 1 ? '' : 's'} within ±${toleranceSmallSquares} small sq, then tap Check Plot.`,
      });
      return;
    }
    if (evaluation.isFullMarks) {
      setCheckResult({
        ok: true,
        text: `AO3 Plot Check (${evaluation.earnedMarks}/${evaluation.totalMarks}): Every recorded mean plotted within +/-${toleranceSmallSquares} small sq${hasAnyAnomaly ? ' and anomaly circled' : ''}.`,
      });
      return;
    }
    const hints = [];
    if (evaluation.matchedCount < evaluation.targetCount) {
      hints.push(
        `Matched ${evaluation.matchedCount}/${evaluation.targetCount} table rows within +/-${toleranceSmallSquares} sq.`
      );
    }
    if (hasAnyAnomaly && !allAnomaliesCircled) {
      hints.push('Tap the orange off-curve cross to circle and omit the anomaly.');
    }
    setCheckResult({
      ok: false,
      text: `AO3 Plot Check (${evaluation.earnedMarks}/${evaluation.totalMarks}): ${hints.join(' ')}`,
    });
  }, [
    dataPoints.length,
    plottedPoints.length,
    hasAnyAnomaly,
    evaluation,
    toleranceSmallSquares,
    allAnomaliesCircled,
  ]);

  const handleClearPlots = useCallback(() => {
    setPlottedPoints([]);
    setCheckResult(null);
  }, []);

  const highlightedPoint = useMemo(() => {
    if (highlightedKey === null || highlightedKey === undefined) return null;
    return dataPoints.find((pt) => pt.key === highlightedKey) || null;
  }, [dataPoints, highlightedKey]);

  const xSym = xAxis.symbol || 'x';
  const ySym = yAxis.symbol || 'y';
  const masterEquationMarkdown = hoverCoord
    ? `$n_{${xSym}} = \\dfrac{${hoverCoord.x.toFixed(2)} - ${xScale.min}}{${xScale.smallStep}} = ${hoverCoord.nx.toFixed(1)}\\text{ sq}, \\quad n_{${ySym}} = \\dfrac{${hoverCoord.y.toFixed(2)} - ${yScale.min}}{${yScale.smallStep}} = ${hoverCoord.ny.toFixed(1)}\\text{ sq}$`
    : `$n_{\\text{small}} = \\dfrac{q - q_{\\min}}{\\Delta q_{\\text{small}}} \\quad (\\Delta ${xSym} = ${xScale.smallStep},\\; \\Delta ${ySym} = ${yScale.smallStep})$`;

  const actionStrip = (
    <div className="flex flex-wrap items-center justify-between gap-1 shrink-0">
      <div className="flex items-center gap-1 flex-wrap">
        <button
          type="button"
          aria-pressed={showBestFit}
          onClick={() => setShowBestFit((prev) => !prev)}
          className={[
            'min-h-[38px] px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors',
            showBestFit
              ? 'bg-[#A79BFF]/18 border-[#A79BFF]/70 text-[#C4B5FD]'
              : 'bg-[#0A0A0A] border-[#1F1F1F] text-[#9CA3AF] hover:text-[#F5F5F5]',
          ].join(' ')}
        >
          <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Best-Fit</span>
        </button>

        <button
          type="button"
          aria-pressed={tabletTolerance}
          onClick={() => setTabletTolerance((prev) => !prev)}
          className={[
            'min-h-[38px] px-2.5 rounded-md border font-studio-mono text-[10.5px] font-semibold transition-colors',
            tabletTolerance
              ? 'bg-[#00D4AA]/15 border-[#00D4AA]/50 text-[#00D4AA]'
              : 'bg-[#0A0A0A] border-[#1F1F1F] text-[#C8CDD5] hover:border-[#00D4AA]/40',
          ].join(' ')}
          title="Switch between Edexcel exam tolerance (+/-0.5 sq) and tablet touch tolerance (+/-1.0 sq)"
        >
          {tabletTolerance ? '±1.0 sq (Tablet)' : '±0.5 sq'}
        </button>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleCheckPlot}
          className="min-h-[38px] px-3 rounded-md bg-[#00D4AA] hover:bg-[#00E5B8] text-[#050505] font-studio-display text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
        >
          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{compact ? 'Check' : 'Check Plot'}</span>
        </button>

        <button
          type="button"
          onClick={handleClearPlots}
          disabled={plottedPoints.length === 0}
          aria-label="Clear student-plotted crosses"
          className="min-h-[38px] px-2.5 rounded-md bg-[#141414] hover:bg-[#1C1C1C] disabled:opacity-40 border border-[#24262B] text-[11px] font-medium text-[#E5E7EB] inline-flex items-center gap-1 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {!compact && <span>Clear</span>}
        </button>
      </div>
    </div>
  );

  const feedbackBanner = checkResult ? (
    <div
      role="status"
      aria-live="polite"
      className={[
        'px-2.5 py-1.5 rounded border text-[11px] font-studio-mono leading-snug whitespace-normal shrink-0',
        checkResult.ok
          ? 'bg-[#00D4AA]/12 border-[#00D4AA]/50 text-[#00D4AA]'
          : 'bg-[#FF6B35]/12 border-[#FF6B35]/45 text-[#F5F5F5]',
      ].join(' ')}
    >
      {checkResult.text}
    </div>
  ) : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-1.5">
      {controlsPosition !== 'bottom' && actionStrip}
      {controlsPosition !== 'bottom' && feedbackBanner}

      {/* Main SVG Edexcel Exam Graph Paper (5x5 major bold blocks + minor small squares) */}
      <div className="flex-1 min-h-0 bg-[#050505] border border-[#1F1F1F] rounded flex items-center justify-center overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={ariaLabel}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverCoord(null)}
          onClick={handleSvgClick}
          className="w-full h-full block select-none cursor-crosshair"
        >
          <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="#050505" />

          {/* Vertical gridlines (5x5 major bold blocks + minor small squares) */}
          {Array.from({ length: xScale.totalSmallSquares + 1 }).map((_, idx) => {
            const x = PAD.left + (idx / xScale.totalSmallSquares) * PLOT_W;
            const isMajor = idx % xScale.smallPerMajor === 0;
            const val = xScale.min + idx * xScale.smallStep;
            return (
              <g key={`vx-${idx}`}>
                <line
                  x1={x}
                  y1={PAD.top}
                  x2={x}
                  y2={PAD.top + PLOT_H}
                  stroke={isMajor ? 'rgba(0,212,170,0.24)' : 'rgba(255,255,255,0.055)'}
                  strokeWidth={isMajor ? 1.15 : 0.6}
                />
                {isMajor && (
                  <text
                    x={x}
                    y={SVG_H - 15}
                    textAnchor="middle"
                    fill="#9CA3AF"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatAxisTick(val, xScale.majorStep)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Horizontal gridlines (5x5 major bold blocks + minor small squares) */}
          {Array.from({ length: yScale.totalSmallSquares + 1 }).map((_, idx) => {
            const y = PAD.top + PLOT_H - (idx / yScale.totalSmallSquares) * PLOT_H;
            const isMajor = idx % yScale.smallPerMajor === 0;
            const val = yScale.min + idx * yScale.smallStep;
            return (
              <g key={`hy-${idx}`}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={PAD.left + PLOT_W}
                  y2={y}
                  stroke={isMajor ? 'rgba(0,212,170,0.24)' : 'rgba(255,255,255,0.055)'}
                  strokeWidth={isMajor ? 1.15 : 0.6}
                />
                {isMajor && (
                  <text
                    x={PAD.left - 7}
                    y={y + 3}
                    textAnchor="end"
                    fill="#9CA3AF"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatAxisTick(val, yScale.majorStep)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Crisp axes */}
          <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={PAD.top + PLOT_H} stroke="#9CA3AF" strokeWidth="1.5" />
          <line x1={PAD.left} y1={PAD.top + PLOT_H} x2={PAD.left + PLOT_W} y2={PAD.top + PLOT_H} stroke="#9CA3AF" strokeWidth="1.5" />

          {/* Axis Labels */}
          <text
            x={PAD.left + PLOT_W / 2}
            y={SVG_H - 3}
            textAnchor="middle"
            fill="#E5E7EB"
            fontSize="10"
            fontWeight="600"
            fontFamily="IBM Plex Sans, sans-serif"
          >
            {xAxis.label}
          </text>
          <text
            x="18"
            y={PAD.top + PLOT_H / 2}
            textAnchor="middle"
            fill="#E5E7EB"
            fontSize="10"
            fontWeight="600"
            fontFamily="IBM Plex Sans, sans-serif"
            transform={`rotate(-90 18 ${PAD.top + PLOT_H / 2})`}
          >
            {yAxis.label}
          </text>

          {/* Hover crosshair guides */}
          {hoverCoord && (
            <g pointerEvents="none">
              <line x1={hoverCoord.px} y1={PAD.top} x2={hoverCoord.px} y2={PAD.top + PLOT_H} stroke="#00D4AA" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="3 3" />
              <line x1={PAD.left} y1={hoverCoord.py} x2={PAD.left + PLOT_W} y2={hoverCoord.py} stroke="#00D4AA" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="3 3" />
            </g>
          )}

          {/* Smooth Best-Fit Curve/Line (#A79BFF) */}
          {bestFitPath && (
            <path
              d={bestFitPath}
              fill="none"
              stroke="#A79BFF"
              strokeOpacity="0.88"
              strokeWidth="2.1"
              pointerEvents="none"
            />
          )}

          {/* Recorded Table Row Target Guides (syncing highlight bidirectionally with Results Table) */}
          {dataPoints.map((pt, idx) => {
            const cx = toPxX(pt.x);
            const cy = toPxY(pt.y);
            const isHighlighted = highlightedKey !== null && pt.key === highlightedKey;
            const isMatched = evaluation.matchedTargetIndices.includes(idx);

            return (
              <g
                key={pt.key}
                role="button"
                tabIndex={0}
                aria-label={`${pt.label || `Data point ${idx + 1}`}. ${isMatched ? 'Matched by your plotted cross.' : 'Activate to highlight row in table.'}`}
                onClick={() => {
                  onHighlightPoint?.(pt.key);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    onHighlightPoint?.(pt.key);
                  }
                }}
                className="cursor-pointer focus:outline-none ramp-anomaly-marker"
              >
                <circle cx={cx} cy={cy} r="16" fill="transparent" />
                {isHighlighted && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="10"
                    fill="rgba(0,212,170,0.14)"
                    stroke="#00D4AA"
                    strokeWidth="1.5"
                  />
                )}
                <line x1={cx - 4.2} y1={cy - 4.2} x2={cx + 4.2} y2={cy + 4.2} stroke={isMatched || isHighlighted ? '#00D4AA' : 'rgba(245,245,245,0.6)'} strokeWidth={isHighlighted ? 2.1 : 1.5} strokeLinecap="round" />
                <line x1={cx - 4.2} y1={cy + 4.2} x2={cx + 4.2} y2={cy - 4.2} stroke={isMatched || isHighlighted ? '#00D4AA' : 'rgba(245,245,245,0.6)'} strokeWidth={isHighlighted ? 2.1 : 1.5} strokeLinecap="round" />
              </g>
            );
          })}

          {/* Student-Plotted Interactive Crosses */}
          {plottedPoints.map((pt, idx) => {
            const cx = toPxX(pt.x);
            const cy = toPxY(pt.y);
            const matched = evaluation.matchedPointFlags[idx];
            const col = matched ? '#00D4AA' : '#F5F5F5';
            return (
              <g key={`student-pt-${idx}`} pointerEvents="none">
                <line x1={cx - 5.2} y1={cy - 5.2} x2={cx + 5.2} y2={cy + 5.2} stroke={col} strokeWidth="2.2" strokeLinecap="round" />
                <line x1={cx - 5.2} y1={cy + 5.2} x2={cx + 5.2} y2={cy - 5.2} stroke={col} strokeWidth="2.2" strokeLinecap="round" />
              </g>
            );
          })}

          {/* BUG-01: SVG-Locked #FF6B35 Off-Curve Anomaly Tap Rings */}
          {anomalyPoints.map((anom) => {
            const cx = toPxX(anom.x);
            const cy = toPxY(anom.y);
            return (
              <g
                key={anom.key}
                role="button"
                tabIndex={0}
                aria-pressed={Boolean(anom.isExcluded)}
                aria-label={
                  anom.ariaLabel ||
                  `Anomalous reading ${anom.label || ''} ${anom.isExcluded ? 'circled and omitted' : 'off best-fit curve'}. Activate to toggle circle.`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onHighlightPoint?.(anom.rowKey ?? anom.key);
                  onToggleAnomaly?.(anom);
                  setCheckResult(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    onHighlightPoint?.(anom.rowKey ?? anom.key);
                    onToggleAnomaly?.(anom);
                    setCheckResult(null);
                  }
                }}
                className="cursor-pointer focus:outline-none ramp-anomaly-marker"
              >
                <circle cx={cx} cy={cy} r="20" fill="transparent" />
                {anom.isExcluded ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="11"
                    fill="rgba(255,107,53,0.18)"
                    stroke="#FF6B35"
                    strokeWidth="2.4"
                    className="ramp-circled-ring"
                  />
                ) : (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="10"
                    fill="rgba(255,107,53,0.1)"
                    stroke="#FF6B35"
                    strokeWidth="1.3"
                    strokeDasharray="3 2"
                  />
                )}
                <line
                  x1={cx - 4.5}
                  y1={cy - 4.5}
                  x2={cx + 4.5}
                  y2={cy + 4.5}
                  stroke="#FF6B35"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <line
                  x1={cx - 4.5}
                  y1={cy + 4.5}
                  x2={cx + 4.5}
                  y2={cy - 4.5}
                  stroke="#FF6B35"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                {anom.label && (
                  <text
                    x={cx}
                    y={Math.max(PAD.top + 9, cy - 13)}
                    textAnchor="middle"
                    fill="#FF6B35"
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    {anom.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Highlighted Point Small-Square Readout Pill */}
          {highlightedPoint && !hoverCoord && (() => {
            const hx = toPxX(highlightedPoint.x);
            const hy = toPxY(highlightedPoint.y);
            const nx = valueToSmallSquares(highlightedPoint.x, xScale.min, xScale.smallStep);
            const ny = valueToSmallSquares(highlightedPoint.y, yScale.min, yScale.smallStep);
            const pillText = `${nx.toFixed(1)} sq, ${ny.toFixed(1)} sq`;
            const pillW = Math.max(96, pillText.length * 5.8 + 14);
            const pillX = Math.min(SVG_W - PAD.right - pillW, Math.max(PAD.left + 4, hx - pillW / 2));
            const pillY = hy - 28 < PAD.top ? hy + 13 : hy - 26;
            return (
              <g pointerEvents="none">
                <rect
                  x={pillX}
                  y={pillY}
                  width={pillW}
                  height={17}
                  rx="4"
                  fill="#0D0D0D"
                  stroke="#00D4AA"
                  strokeWidth="1.1"
                />
                <text
                  x={pillX + pillW / 2}
                  y={pillY + 11.5}
                  textAnchor="middle"
                  fill="#00D4AA"
                  fontSize="8.8"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {pillText}
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Live Stacked KaTeX Master Plotting Equation */}
      <div className="px-2.5 py-1 rounded bg-[#0A0A0A] border border-[#1F1F1F] text-[11px] text-[#00D4AA] shrink-0 overflow-x-auto scrollbar-thin">
        <ScannableMarkdown variant="tutor" inline>
          {masterEquationMarkdown}
        </ScannableMarkdown>
      </div>
      {controlsPosition === 'bottom' && actionStrip}
      {controlsPosition === 'bottom' && feedbackBanner}
    </div>
  );
}
