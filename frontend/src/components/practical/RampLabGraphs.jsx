import React, { useMemo, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import ScannableMarkdown from '../lesson/ScannableMarkdown';
import ExamGridPlotter from './ExamGridPlotter';
import { roundTo } from '../../lib/rampLabPhysics';

const SVG_W = 540;
const SVG_H = 228;
const PAD = { left: 48, right: 18, top: 18, bottom: 32 };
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
 * Plots every recorded table row as a crisp x cross marker alongside a smooth
 * consistent-trend best-fit curve/line, displays off-curve anomalies for direct
 * exam-style circling, and syncs row highlights bidirectionally with the table.
 */
export default function RampLabGraphs({
  activeGraph = 'd-t',
  onSelectGraph,
  telemetry = [],
  currentMotion,
  idealRun,
  trackDistanceM = 0.8,
  acceleration = 0.9,
  plotModel = null,
  highlightedIvValue = null,
  onHighlightRow = null,
  onToggleExcludeTrial = null,
  graphFeedback = null,
  ivMode = 'height',
  compact = false,
  onAskTutor = null,
  askTutorLabel = 'Ask AI Tutor about this live graph',
  hideExamGridTab = false,
}) {
  const [graphView, setGraphView] = useState('live'); // 'live' | 'exam_grid'
  const isVT = activeGraph === 'v-t';
  const isExamGrid = !hideExamGridTab && graphView === 'exam_grid';

  const rowMeanMarkers = useMemo(
    () => (Array.isArray(plotModel?.rowMeanMarkers) ? plotModel.rowMeanMarkers : []),
    [plotModel]
  );
  const anomalyMarkers = useMemo(
    () => (Array.isArray(plotModel?.anomalyMarkers) ? plotModel.anomalyMarkers : []),
    [plotModel]
  );
  const bestFitCurve = useMemo(
    () => (Array.isArray(plotModel?.bestFitCurve) ? plotModel.bestFitCurve : []),
    [plotModel]
  );

  const trendAcceleration = plotModel?.trendAcceleration ?? acceleration;
  const hasUncircledAnomaly = anomalyMarkers.some((pt) => !pt.isExcluded);
  const circledCount = anomalyMarkers.filter((pt) => pt.isExcluded).length;

  const tMax =
    plotModel?.axisBounds?.tMax ||
    Math.max(1.0, Math.ceil((idealRun?.totalTimeS || 1.5) * 4) / 4);
  const yMax = isVT
    ? plotModel?.axisBounds?.vMax ||
      Math.max(1.2, Math.ceil((idealRun?.finalSpeedMs || 1.5) * 2) / 2)
    : plotModel?.axisBounds?.dMax ||
      Math.max(0.6, Math.ceil(trackDistanceM * 5) / 5);

  const currentT = currentMotion?.t ?? 0;
  const currentY = isVT ? currentMotion?.v ?? 0 : currentMotion?.s ?? 0;

  // Visible portion of the live run curve up to current elapsed time
  const activePoints = useMemo(() => {
    if (!Array.isArray(telemetry) || telemetry.length === 0) return [];
    const filtered = telemetry.filter((pt) => pt.t <= currentT + 1e-4);
    if (filtered.length === 0) return [telemetry[0]];
    return filtered;
  }, [telemetry, currentT]);

  const fullIdealPath = useMemo(() => {
    if (!Array.isArray(telemetry) || telemetry.length === 0) return '';
    return telemetry
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${scaleX(pt.t, tMax).toFixed(1)} ${scaleY(isVT ? pt.v : pt.s, yMax).toFixed(1)}`
      )
      .join(' ');
  }, [telemetry, isVT, tMax, yMax]);

  const bestFitPath = useMemo(() => {
    if (bestFitCurve.length === 0) return '';
    return bestFitCurve
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${scaleX(pt.t, tMax).toFixed(1)} ${scaleY(isVT ? pt.v : pt.s, yMax).toFixed(1)}`
      )
      .join(' ');
  }, [bestFitCurve, isVT, tMax, yMax]);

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

  // Selected coordinate callout for the highlighted row marker
  const highlightedMean = useMemo(() => {
    if (highlightedIvValue === null) return null;
    return rowMeanMarkers.find((m) => Math.abs(m.ivValue - highlightedIvValue) < 1e-4) || null;
  }, [rowMeanMarkers, highlightedIvValue]);

  const handleRowMarkerActivate = (ivVal) => {
    onHighlightRow?.(ivVal);
  };

  const handleAnomalyActivate = (pt) => {
    onHighlightRow?.(pt.ivValue);
    onToggleExcludeTrial?.(pt.ivValue, pt.trialIdx, 'graph');
  };

  // Synchronized chapter-agnostic props for ExamGridPlotter (Part B.3 & B.4)
  const examGridDataPoints = useMemo(
    () =>
      rowMeanMarkers.map((mp) => ({
        key: mp.ivValue.toFixed(2),
        ivValue: mp.ivValue,
        x: mp.meanTimeS,
        y: isVT ? mp.finalSpeedMs : mp.distanceM,
        label: isVT
          ? `Mean (${mp.meanTimeS.toFixed(mp.decimals)} s, ${mp.finalSpeedMs.toFixed(2)} m/s)`
          : `Mean (${mp.meanTimeS.toFixed(mp.decimals)} s, ${mp.distanceM.toFixed(2)} m)`,
      })),
    [rowMeanMarkers, isVT]
  );

  const examGridAnomalies = useMemo(
    () =>
      anomalyMarkers.map((pt) => ({
        key: pt.key,
        rowKey: pt.ivValue.toFixed(2),
        ivValue: pt.ivValue,
        trialIdx: pt.trialIdx,
        x: pt.timeS,
        y: isVT ? pt.finalSpeedMs : pt.distanceM,
        label: pt.trialLabel,
        isExcluded: pt.isExcluded,
        ariaLabel: `Anomalous reading ${pt.trialLabel} = ${pt.timeS.toFixed(pt.decimals)} s${pt.isExcluded ? ', circled and omitted from mean' : ', off best-fit curve'}. Activate to ${pt.isExcluded ? 'restore' : 'circle and omit'}.`,
      })),
    [anomalyMarkers, isVT]
  );

  const examGridBestFit = useMemo(
    () => bestFitCurve.map((pt) => ({ x: pt.t, y: isVT ? pt.v : pt.s })),
    [bestFitCurve, isVT]
  );

  return (
    <section className="h-full bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden flex flex-col">
      {/* Compact Header with >= 44px Tablet Tabs (d-t / v-t + Live Trace / Exam Grid) + Ask Tutor */}
      <div className="px-2 py-1 border-b border-[#1F1F1F] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <div
            role="tablist"
            aria-label="Synchronized kinematics graph type"
            className="flex items-center gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isVT}
              onClick={() => onSelectGraph?.('d-t')}
              className={[
                'ramp-lab-tab min-h-[44px] rounded-md text-xs font-medium transition-colors whitespace-nowrap',
                compact ? 'px-2 py-1' : 'px-2.5 py-1',
                !isVT ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              {compact ? 'd-t' : 'd-t'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isVT}
              onClick={() => onSelectGraph?.('v-t')}
              className={[
                'ramp-lab-tab min-h-[44px] rounded-md text-xs font-medium transition-colors whitespace-nowrap',
                compact ? 'px-2 py-1' : 'px-2.5 py-1',
                isVT ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              {compact ? 'v-t' : 'v-t'}
            </button>
          </div>

          {!hideExamGridTab && (
          <div
            role="tablist"
            aria-label="Graph rendering mode"
            className="flex items-center bg-[#050505] border border-[#1F1F1F] rounded-md p-0.5 gap-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isExamGrid}
              onClick={() => setGraphView('live')}
              className={[
                'ramp-lab-tab min-h-[44px] px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap',
                !isExamGrid ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              Live Trace
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isExamGrid}
              onClick={() => setGraphView('exam_grid')}
              className={[
                'ramp-lab-tab min-h-[44px] px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap',
                isExamGrid ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              Exam Grid
            </button>
          </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-studio-mono text-[10.5px] text-[#00D4AA] truncate">
            {hasUncircledAnomaly ? (
              <span className="text-[#FF6B35]">
                {compact ? 'Tap off-line x' : 'Tap off-line x to circle anomaly'}
              </span>
            ) : circledCount > 0 ? (
              <span>Circled: {circledCount}</span>
            ) : isVT ? (
              <span>{compact ? `a = ${trendAcceleration.toFixed(2)}` : `Gradient a = ${trendAcceleration.toFixed(2)} m/s²`}</span>
            ) : (
              <span>{compact ? `v = ${(currentMotion?.v ?? 0).toFixed(2)}` : `Speed v = ${(currentMotion?.v ?? 0).toFixed(2)} m/s`}</span>
            )}
          </span>

          {onAskTutor && (
            <button
              type="button"
              onClick={onAskTutor}
              aria-label={askTutorLabel}
              title={askTutorLabel}
              className="min-h-[44px] min-w-[44px] rounded-md border border-[#1F1F1F] bg-[#0D0D0D] hover:border-[#00D4AA]/50 hover:text-[#00D4AA] text-[#9CA3AF] inline-flex items-center justify-center transition-colors shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main SVG Plot (Live Trace OR Interactive Edexcel Exam Grid) */}
      <div className="flex-1 min-h-0 p-2 flex flex-col gap-1.5">
        {isExamGrid ? (
          <ExamGridPlotter
            xAxis={{
              label: 'Time / s',
              symbol: 't',
              unit: 's',
              min: 0,
              maxData: Math.max(tMax * 0.85, idealRun?.totalTimeS || 1.35),
            }}
            yAxis={
              isVT
                ? {
                    label: 'Velocity / m/s',
                    symbol: 'v',
                    unit: 'm/s',
                    min: 0,
                    maxData: Math.max(yMax * 0.85, idealRun?.finalSpeedMs || 1.2),
                  }
                : {
                    label: 'Distance / m',
                    symbol: 's',
                    unit: 'm',
                    min: 0,
                    maxData: Math.max(yMax * 0.85, trackDistanceM),
                  }
            }
            dataPoints={examGridDataPoints}
            anomalyPoints={examGridAnomalies}
            bestFitPoints={examGridBestFit}
            highlightedKey={highlightedIvValue !== null ? highlightedIvValue.toFixed(2) : null}
            onHighlightPoint={(rowKey) => {
              const parsed = Number(rowKey);
              if (Number.isFinite(parsed)) onHighlightRow?.(parsed);
            }}
            onToggleAnomaly={(anom) => {
              onHighlightRow?.(anom.ivValue);
              onToggleExcludeTrial?.(anom.ivValue, anom.trialIdx, 'graph');
            }}
            compact={compact}
            ariaLabel={
              isVT
                ? 'Interactive Edexcel exam graph paper for velocity-time plotting and anomaly circling'
                : 'Interactive Edexcel exam graph paper for distance-time plotting and anomaly circling'
            }
          />
        ) : (
          <>
        <div className="flex-1 min-h-0 bg-[#050505] border border-[#1F1F1F] rounded flex items-center justify-center overflow-hidden">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label={
              isVT
                ? 'Interactive velocity-time graph with plotted row markers and clickable anomalies'
                : 'Interactive distance-time graph with plotted row markers and clickable anomalies'
            }
            className="w-full h-full block select-none"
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
                    fontSize="9.5"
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
                    x={PAD.left - 7}
                    y={scaleY(yv, yMax) + 3}
                    textAnchor="end"
                    fill="#9CA3AF"
                    fontSize="9.5"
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
              fontSize="9.5"
              fontFamily="IBM Plex Sans, sans-serif"
            >
              Time / s
            </text>
            <text
              x="12"
              y={PAD.top + PLOT_H / 2}
              textAnchor="middle"
              fill="#C8CDD5"
              fontSize="9.5"
              fontFamily="IBM Plex Sans, sans-serif"
              transform={`rotate(-90 12 ${PAD.top + PLOT_H / 2})`}
            >
              {isVT ? 'Velocity / m/s' : 'Distance / m'}
            </text>

            {/* Shaded Triangle Area under v-t graph */}
            {isVT && shadedAreaPolygon && (
              <polygon
                points={shadedAreaPolygon}
                fill="#00D4AA"
                fillOpacity="0.14"
                stroke="#00D4AA"
                strokeOpacity="0.32"
                strokeWidth="1"
              />
            )}

            {/* Faint reference kinematics path */}
            {fullIdealPath && (
              <path
                d={fullIdealPath}
                fill="none"
                stroke="#00D4AA"
                strokeOpacity="0.2"
                strokeWidth="1.3"
                strokeDasharray="4 4"
              />
            )}

            {/* Smooth Best-Fit Curve/Line computed from consistent trend (ignoring outliers) */}
            {bestFitPath && (
              <path
                d={bestFitPath}
                fill="none"
                stroke="#A79BFF"
                strokeOpacity="0.85"
                strokeWidth="2"
              />
            )}

            {/* Live animated trace up to current physics time */}
            {livePath && (
              <path
                d={livePath}
                fill="none"
                stroke="#00D4AA"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            )}

            {/* Plotted Row Mean x Cross Markers */}
            {rowMeanMarkers.map((mp) => {
              const cx = scaleX(mp.meanTimeS, tMax);
              const cy = scaleY(isVT ? mp.finalSpeedMs : mp.distanceM, yMax);
              const isHighlighted =
                highlightedIvValue !== null && Math.abs(mp.ivValue - highlightedIvValue) < 1e-4;
              const coordLabel = isVT
                ? `(${mp.meanTimeS.toFixed(mp.decimals)} s, ${mp.finalSpeedMs.toFixed(2)} m/s)`
                : `(${mp.meanTimeS.toFixed(mp.decimals)} s, ${mp.distanceM.toFixed(2)} m)`;
              const ivLabel =
                ivMode === 'distance'
                  ? `distance ${mp.ivValue.toFixed(2)} m`
                  : `ramp height ${mp.ivValue.toFixed(2)} m`;

              return (
                <g
                  key={mp.key}
                  role="button"
                  tabIndex={0}
                  aria-label={`Recorded row ${ivLabel}, mean ${coordLabel}. Activate to highlight row in table.`}
                  onClick={() => handleRowMarkerActivate(mp.ivValue)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleRowMarkerActivate(mp.ivValue);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {/* Generous r=19 touch hit target in viewBox units */}
                  <circle cx={cx} cy={cy} r="19" fill="transparent" />

                  {/* Luminous highlight halo when row is selected */}
                  {isHighlighted && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="11"
                      fill="rgba(0, 212, 170, 0.16)"
                      stroke="#00D4AA"
                      strokeWidth="1.6"
                    />
                  )}

                  {/* Crisp x cross marker */}
                  <line
                    x1={cx - 4.5}
                    y1={cy - 4.5}
                    x2={cx + 4.5}
                    y2={cy + 4.5}
                    stroke={isHighlighted ? '#00D4AA' : '#F5F5F5'}
                    strokeWidth={isHighlighted ? 2.2 : 1.8}
                    strokeLinecap="round"
                  />
                  <line
                    x1={cx - 4.5}
                    y1={cy + 4.5}
                    x2={cx + 4.5}
                    y2={cy - 4.5}
                    stroke={isHighlighted ? '#00D4AA' : '#F5F5F5'}
                    strokeWidth={isHighlighted ? 2.2 : 1.8}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Off-Curve Anomaly x Markers (Tap Directly on Graph to Circle & Omit) */}
            {anomalyMarkers.map((pt) => {
              const cx = scaleX(pt.timeS, tMax);
              const cy = scaleY(isVT ? pt.finalSpeedMs : pt.distanceM, yMax);
              const isRowHighlighted =
                highlightedIvValue !== null && Math.abs(pt.ivValue - highlightedIvValue) < 1e-4;
              const ivLabel =
                ivMode === 'distance'
                  ? `distance ${pt.ivValue.toFixed(2)} m`
                  : `ramp height ${pt.ivValue.toFixed(2)} m`;

              return (
                <g
                  key={pt.key}
                  role="button"
                  tabIndex={0}
                  aria-pressed={pt.isExcluded}
                  aria-label={`Anomalous reading ${pt.trialLabel} = ${pt.timeS.toFixed(pt.decimals)} s at ${ivLabel}${pt.isExcluded ? ', circled and omitted from mean' : ', off best-fit curve'}. Activate to ${pt.isExcluded ? 'restore' : 'circle and omit'}.`}
                  onClick={() => handleAnomalyActivate(pt)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleAnomalyActivate(pt);
                    }
                  }}
                  className="cursor-pointer focus:outline-none ramp-anomaly-marker"
                >
                  {/* Generous r=20 touch hit target in viewBox units */}
                  <circle cx={cx} cy={cy} r="20" fill="transparent" />

                  {/* Row-highlight halo */}
                  {isRowHighlighted && !pt.isExcluded && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="13"
                      fill="rgba(255, 107, 53, 0.14)"
                      stroke="#FF6B35"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                  )}

                  {/* Subtle uncircled prompt ring so students notice off-curve outlier */}
                  {!pt.isExcluded && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="9.5"
                      fill="rgba(255, 107, 53, 0.1)"
                      stroke="#FF6B35"
                      strokeOpacity="0.65"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                  )}

                  {/* Bold #FF6B35 Edexcel Exam Circle Ring when circled/omitted */}
                  {pt.isExcluded && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="10.5"
                      fill="rgba(255, 107, 53, 0.16)"
                      stroke="#FF6B35"
                      strokeWidth="2.4"
                      className="ramp-circled-ring"
                    />
                  )}

                  {/* Off-curve x cross */}
                  <line
                    x1={cx - 4.5}
                    y1={cy - 4.5}
                    x2={cx + 4.5}
                    y2={cy + 4.5}
                    stroke="#FF6B35"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <line
                    x1={cx - 4.5}
                    y1={cy + 4.5}
                    x2={cx + 4.5}
                    y2={cy - 4.5}
                    stroke="#FF6B35"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  <text
                    x={cx}
                    y={Math.max(PAD.top + 9, cy - 13)}
                    textAnchor="middle"
                    fill="#FF6B35"
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {pt.trialLabel}
                  </text>
                </g>
              );
            })}

            {/* Coordinate Pill for Highlighted Row Mean Marker */}
            {highlightedMean && (() => {
              const hx = scaleX(highlightedMean.meanTimeS, tMax);
              const hy = scaleY(
                isVT ? highlightedMean.finalSpeedMs : highlightedMean.distanceM,
                yMax
              );
              const pillText = isVT
                ? `(${highlightedMean.meanTimeS.toFixed(highlightedMean.decimals)} s, ${highlightedMean.finalSpeedMs.toFixed(2)} m/s)`
                : `(${highlightedMean.meanTimeS.toFixed(highlightedMean.decimals)} s, ${highlightedMean.distanceM.toFixed(2)} m)`;
              const pillW = Math.max(108, pillText.length * 5.8 + 14);
              const pillX = Math.min(
                SVG_W - PAD.right - pillW,
                Math.max(PAD.left + 4, hx - pillW / 2)
              );
              const pillY = hy - 30 < PAD.top ? hy + 14 : hy - 28;
              return (
                <g pointerEvents="none">
                  <rect
                    x={pillX}
                    y={pillY}
                    width={pillW}
                    height={18}
                    rx="4"
                    fill="#0D0D0D"
                    stroke="#00D4AA"
                    strokeWidth="1.1"
                  />
                  <text
                    x={pillX + pillW / 2}
                    y={pillY + 12}
                    textAnchor="middle"
                    fill="#00D4AA"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {pillText}
                  </text>
                </g>
              );
            })()}

            {/* Live moving point */}
            <circle
              cx={scaleX(currentT, tMax)}
              cy={scaleY(currentY, yMax)}
              r="4.2"
              fill="#00D4AA"
              stroke="#050505"
              strokeWidth="1.5"
              pointerEvents="none"
            />
          </svg>
        </div>

        {/* Concise 1-Line Graph Feedback Pill OR Stacked Formula Bar */}
        {graphFeedback ? (
          <div
            role="status"
            aria-live="polite"
            className="px-2.5 py-1.5 rounded bg-[#FF6B35]/12 border border-[#FF6B35]/45 text-[11px] font-studio-mono text-[#F5F5F5] truncate shrink-0"
          >
            {graphFeedback}
          </div>
        ) : (
          <div className="px-2.5 py-1.5 rounded bg-[#0A0A0A] border border-[#1F1F1F] text-[11.5px] text-[#C8CDD5] shrink-0">
            <ScannableMarkdown variant="tutor" inline>
              {isVT
                ? `**Triangle area:** $\\text{Area} = \\dfrac{1}{2}bh = \\dfrac{1}{2} \\times ${currentT.toFixed(2)} \\times ${currentY.toFixed(2)} = ${shadedDistance.toFixed(2)}\\text{ m}$ (distance $s$).`
                : `**Upward curve:** Increasing gradient shows the toy car is accelerating ($v = \\dfrac{s}{t}$).`}
            </ScannableMarkdown>
          </div>
        )}
          </>
        )}
      </div>
    </section>
  );
}
