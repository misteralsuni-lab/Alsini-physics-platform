import React, { useMemo, useState, useEffect } from 'react';
import { Video, ChevronDown, ChevronUp, ArrowLeft, Database, Maximize2 } from 'lucide-react';
import ExamGridPlotter from './ExamGridPlotter';
import RampFullscreenOverlay from './RampFullscreenOverlay';
import ScannableMarkdown from '../lesson/ScannableMarkdown';
import { MEDIA_CONFIG, parseVttCues } from '../../lib/practicalMediaConfig';
import {
  RAMP_LENGTH_M,
  DEFAULT_CARD_LENGTH_M,
  computeAcceleration,
  computeIdealRun,
} from '../../lib/rampLabPhysics';

/**
 * Step 3 ("Exam Grid") dedicated plotting workspace.
 * Defaults honestly to "My Lab Runs (N)" populated strictly from actual Step 2
 * trials (zero fake pre-filled points), with an explicit "Sample Exam Data"
 * opt-in toggle and a true Full Screen theater overlay.
 */
export default function RampLabStep3ExamGrid({
  ivMode = 'distance',
  rows = [],
  rowStatsList = [],
  rampHeightM = 0.2,
  trackDistanceM = 0.8,
  decimals = 2,
  anomalyMarkers = [],
  highlightedIvValue = null,
  onToggleAnomaly,
  onGoToGuidedLab,
}) {
  const [dataSource, setDataSource] = useState('mine'); // 'mine' | 'sample'
  const [isGridFullScreen, setIsGridFullScreen] = useState(false);
  const [plottingVideoOpen, setPlottingVideoOpen] = useState(false);
  const [plottingVideoAvailable, setPlottingVideoAvailable] = useState(false);
  const [plottingVideoError, setPlottingVideoError] = useState(false);
  const [plottingVttCues, setPlottingVttCues] = useState([]);

  useEffect(() => {
    if (!plottingVideoOpen) return undefined;
    let cancelled = false;
    if (MEDIA_CONFIG.step3Mp4 && !plottingVideoAvailable) {
      fetch(MEDIA_CONFIG.step3Mp4, { method: 'HEAD' })
        .then((res) => {
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!cancelled && res.ok && ct.startsWith('video/')) {
            setPlottingVideoAvailable(true);
          }
        })
        .catch(() => {});
    }
    if (plottingVttCues.length === 0) {
      fetch(MEDIA_CONFIG.step3Vtt)
        .then((res) => (res.ok ? res.text() : ''))
        .then((text) => {
          if (!cancelled && text) setPlottingVttCues(parseVttCues(text));
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [plottingVideoOpen, plottingVideoAvailable, plottingVttCues.length]);

  const recordedPoints = useMemo(
    () =>
      rowStatsList
        .filter((item) => item.stats.meanTimeS !== null)
        .map((item) => {
          if (ivMode === 'height') {
            const avgV = item.stats.averageSpeedMs ?? trackDistanceM / item.stats.meanTimeS;
            return {
              key: `row-${item.row.ivValue.toFixed(2)}`,
              ivValue: item.row.ivValue,
              x: item.row.ivValue,
              y: avgV,
              meanTimeS: item.stats.meanTimeS,
              label: `h=${item.row.ivValue.toFixed(2)}m`,
            };
          }
          return {
            key: `row-${item.row.ivValue.toFixed(2)}`,
            ivValue: item.row.ivValue,
            x: item.stats.meanTimeS,
            y: item.row.ivValue,
            meanTimeS: item.stats.meanTimeS,
            label: `s=${item.row.ivValue.toFixed(2)}m`,
          };
        }),
    [rowStatsList, ivMode, trackDistanceM]
  );

  const samplePoints = useMemo(
    () =>
      rows.map((r) => {
        const hM = ivMode === 'height' ? r.ivValue : rampHeightM;
        const distM = ivMode === 'distance' ? r.ivValue : trackDistanceM;
        const a = computeAcceleration(hM, RAMP_LENGTH_M);
        const idRun = computeIdealRun(distM, a, DEFAULT_CARD_LENGTH_M);
        if (ivMode === 'height') {
          return {
            key: `sample-${r.ivValue.toFixed(2)}`,
            ivValue: r.ivValue,
            x: hM,
            y: distM / idRun.totalTimeS,
            meanTimeS: idRun.totalTimeS,
            label: `h=${hM.toFixed(2)}m`,
          };
        }
        return {
          key: `sample-${r.ivValue.toFixed(2)}`,
          ivValue: r.ivValue,
          x: idRun.totalTimeS,
          y: distM,
          meanTimeS: idRun.totalTimeS,
          label: `s=${distM.toFixed(2)}m`,
        };
      }),
    [rows, ivMode, rampHeightM, trackDistanceM]
  );

  const isSampleMode = dataSource === 'sample';
  const activePoints = isSampleMode ? samplePoints : recordedPoints;
  const activeBestFit = activePoints.length >= 2 ? activePoints : [];
  const activeAnomalies =
    !isSampleMode && ivMode === 'distance'
      ? anomalyMarkers.map((pt) => ({
          key: pt.key,
          rowKey: `row-${pt.ivValue.toFixed(2)}`,
          ivValue: pt.ivValue,
          trialIdx: pt.trialIdx,
          x: pt.timeS,
          y: pt.distanceM,
          label: pt.trialLabel,
          isExcluded: pt.isExcluded,
        }))
      : [];

  const xAxisConfig =
    ivMode === 'height'
      ? { label: 'Ramp height h / m', symbol: 'h', unit: 'm', min: 0, maxData: 0.35 }
      : { label: 'Mean time t / s', symbol: 't', unit: 's', min: 0, maxData: 2.0 };

  const yAxisConfig =
    ivMode === 'height'
      ? { label: 'Average speed v / m/s', symbol: 'v', unit: 'm/s', min: 0, maxData: 1.2 }
      : { label: 'Distance s / m', symbol: 's', unit: 'm', min: 0, maxData: 1.2 };

  const axisSubtitle =
    ivMode === 'distance'
      ? `Distance s / m vs. Mean time t / s (h = ${rampHeightM.toFixed(2)} m locked)`
      : `Average speed v / m/s vs. Ramp height h / m (s = ${trackDistanceM.toFixed(2)} m locked)`;

  const handleGridAnomalyToggle = (anom) => {
    if (anom?.ivValue !== undefined && anom?.trialIdx !== undefined) {
      onToggleAnomaly?.(anom.ivValue, anom.trialIdx, 'graph');
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3 lg:px-4 py-3 pb-10 space-y-3">
      {/* Row 2 Compact Strip: Honest Data Source Toggle + 1-Min Plotting Video Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Exam grid data source"
            className="flex items-center bg-[#050505] border border-[#1F1F1F] rounded-md p-0.5 gap-0.5"
          >
            <button
              type="button"
              id="step3-source-mine"
              aria-pressed={!isSampleMode}
              onClick={() => setDataSource('mine')}
              className={[
                'min-h-[34px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap',
                !isSampleMode
                  ? 'bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/45'
                  : 'text-[#9CA3AF] hover:text-white border border-transparent',
              ].join(' ')}
            >
              <span>My Lab Runs ({recordedPoints.length})</span>
            </button>
            <button
              type="button"
              id="step3-source-sample"
              aria-pressed={isSampleMode}
              onClick={() => setDataSource('sample')}
              className={[
                'min-h-[34px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap',
                isSampleMode
                  ? 'bg-[#A79BFF]/18 text-[#C4B5FD] border border-[#A79BFF]/50'
                  : 'text-[#9CA3AF] hover:text-white border border-transparent',
              ].join(' ')}
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sample Exam Data</span>
            </button>
          </div>

          <span className="font-studio-mono text-[11px] text-[#9CA3AF]">
            {axisSubtitle}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setPlottingVideoOpen((prev) => !prev)}
          aria-expanded={plottingVideoOpen}
          className="min-h-[34px] px-2.5 rounded-md bg-[#0A0A0A] hover:bg-[#141414] border border-[#1F1F1F] inline-flex items-center gap-1.5 text-xs font-medium text-[#E5E7EB] transition-colors whitespace-nowrap"
        >
          <Video className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
          <span>1-Min Plotting Example</span>
          {plottingVideoOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#8A8F98]" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#8A8F98]" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Collapsible 1-Min Plotting Walkthrough */}
      {plottingVideoOpen && (
        <div className="p-3 rounded-lg border border-[#1F1F1F] bg-[#07090D]">
          {plottingVideoAvailable && !plottingVideoError ? (
            <div className="max-w-2xl mx-auto aspect-video rounded overflow-hidden bg-black">
              <video
                controls
                preload="metadata"
                playsInline
                width={1280}
                height={720}
                className="w-full h-full"
                onError={() => setPlottingVideoError(true)}
              >
                <source
                  src={MEDIA_CONFIG.step3Mp4}
                  type="video/mp4"
                  onError={() => setPlottingVideoError(true)}
                />
                <track
                  kind="captions"
                  src={MEDIA_CONFIG.step3Vtt}
                  srcLang="en"
                  label="English"
                  default
                />
              </video>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto rounded-md bg-[#0A0A0A] border border-[#1F1F1F] p-3 space-y-2">
              <div className="font-studio-mono text-[10.5px] uppercase tracking-wider text-[#00D4AA]">
                Step-by-Step Plotting Walkthrough Script (0:40)
              </div>
              {plottingVttCues.length > 0 ? (
                <ol className="space-y-1.5 text-xs text-[#D1D5DB] leading-relaxed">
                  {plottingVttCues.map((cue, idx) => (
                    <li key={`${cue.start}-${idx}`} className="flex items-start gap-2.5">
                      <span className="font-studio-mono tabular-nums text-[10.5px] text-[#00D4AA] shrink-0 pt-0.5">
                        {cue.start}
                      </span>
                      <span>{cue.text}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-xs text-[#9CA3AF]">
                  Use the Master Plotting Equation below: divide each table value by the value of one small square, then mark a sharp cross within half a small square.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* 68% Exam Grid (>= 540px tall) / 32% Synced Results & Master Plotting Equation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div
          id="step3-exam-grid-host"
          className="lg:col-span-8 min-h-[540px] bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden flex flex-col"
        >
          {/* Exam Grid Card Header with Full Screen Trigger */}
          <div className="px-3 py-1.5 bg-[#0A0A0A] border-b border-[#1F1F1F] flex items-center justify-between gap-2 shrink-0">
            <h2 className="font-studio-display text-xs font-semibold text-white">
              Interactive Exam Graph Paper
            </h2>
            <button
              type="button"
              id="examgrid-fullscreen-btn"
              onClick={() => setIsGridFullScreen(true)}
              aria-label="Open Exam Grid in Full Screen overlay"
              className="min-h-[32px] px-2.5 rounded-md border border-[#1F1F1F] hover:border-[#00D4AA]/55 bg-[#0D0D0D] hover:bg-[#141414] text-xs font-medium text-[#C8CDD5] hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#00D4AA] shrink-0" aria-hidden="true" />
              <span>Full Screen</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 p-2.5 flex flex-col">
            {!isGridFullScreen ? (
              <ExamGridPlotter
                xAxis={xAxisConfig}
                yAxis={yAxisConfig}
                dataPoints={activePoints}
                anomalyPoints={activeAnomalies}
                bestFitPoints={activeBestFit}
                highlightedKey={highlightedIvValue ? `row-${highlightedIvValue.toFixed(2)}` : null}
                onToggleAnomaly={handleGridAnomalyToggle}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center bg-[#07090D] rounded border border-[#1F1F1F] p-6">
                <p className="font-studio-mono text-xs text-[#9CA3AF]">
                  Exam Grid is active in Full Screen overlay.
                </p>
                <button
                  type="button"
                  onClick={() => setIsGridFullScreen(false)}
                  className="min-h-[36px] px-3 rounded-md border border-[#00D4AA]/45 bg-[#00D4AA]/12 text-[#00D4AA] text-xs font-medium"
                >
                  Return to Page View
                </button>
              </div>
            )}
          </div>
        </div>

        <aside className="lg:col-span-4 flex flex-col gap-3">
          <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden">
            <div className="px-3 py-2 bg-[#0A0A0A] border-b border-[#1F1F1F] flex items-center justify-between gap-2">
              <h2 className="font-studio-display text-xs font-semibold text-white">
                {isSampleMode ? 'Sample Exam Data' : `My Lab Runs (${recordedPoints.length})`}
              </h2>
              <span
                className={[
                  'font-studio-mono text-[10px] px-1.5 py-0.5 rounded border',
                  isSampleMode
                    ? 'text-[#C4B5FD] bg-[#A79BFF]/12 border-[#A79BFF]/35'
                    : 'text-[#00D4AA] bg-[#00D4AA]/10 border-[#00D4AA]/30',
                ].join(' ')}
              >
                {isSampleMode ? 'Practice Set' : `${decimals} d.p.`}
              </span>
            </div>

            {!isSampleMode && recordedPoints.length === 0 ? (
              <div className="p-4 space-y-3 text-xs text-[#C8CDD5]">
                <p className="leading-relaxed">
                  No lab trials recorded yet. Complete runs in <strong className="text-white">Guided Lab</strong> to plot your own readings, or load sample data to practice the exam grid.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onGoToGuidedLab}
                    className="min-h-[38px] px-3 rounded-md bg-[#00D4AA] hover:bg-[#00E5B8] text-[#050505] font-studio-display text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Run Trials in Guided Lab</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDataSource('sample')}
                    className="min-h-[38px] px-3 rounded-md bg-[#141414] hover:bg-[#1C1C1C] border border-[#24262B] text-xs font-medium text-[#E5E7EB] transition-colors"
                  >
                    Load Sample Exam Data
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-2 overflow-x-auto space-y-2">
                <table className="w-full text-left text-xs font-studio-mono">
                  <thead>
                    <tr className="text-[10.5px] text-white border-b border-[#00D4AA]">
                      <th scope="col" className="py-1.5 px-2">{ivMode === 'height' ? 'h / m' : 's / m'}</th>
                      <th scope="col" className="py-1.5 px-2">Mean t / s</th>
                      <th scope="col" className="py-1.5 px-2">Avg v / m/s</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activePoints.map((pt) => {
                      const meanT = Number(pt.meanTimeS ?? pt.x);
                      const avgV =
                        ivMode === 'height'
                          ? Number(pt.y)
                          : meanT > 1e-6
                            ? Number(pt.y) / meanT
                            : 0;
                      return (
                        <tr key={pt.key} className="border-b border-white/[0.05] text-[#D1D5DB]">
                          <th scope="row" className="py-1.5 px-2 font-normal">
                            {Number.isFinite(pt.ivValue) ? pt.ivValue.toFixed(2) : '-'}
                          </th>
                          <td className="py-1.5 px-2 text-[#00D4AA]">
                            {meanT.toFixed(decimals)}
                          </td>
                          <td className="py-1.5 px-2">{avgV.toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {!isSampleMode && recordedPoints.length === 1 && (
                  <p className="px-2 pb-1 text-[11px] text-[#9CA3AF]">
                    1 preset recorded. Record at least 2 presets in Guided Lab to draw a full best-fit curve.
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-3 space-y-2">
            <h3 className="font-studio-display text-xs font-semibold text-[#00D4AA]">
              Master Plotting Equation
            </h3>
            <div className="px-2.5 py-2 rounded bg-[#050505] border border-[#1F1F1F] text-[#E5E7EB] overflow-x-auto">
              <ScannableMarkdown>
                {'$$n_{\\text{small}} = \\dfrac{q - q_{\\min}}{\\Delta q_{\\text{small}}}$$'}
              </ScannableMarkdown>
            </div>
            <p className="text-[11.5px] text-[#9CA3AF] leading-relaxed">
              Plot crosses cleanly within half a small square (or toggle Tablet Tolerance for +/-1.0 small square).
            </p>
          </section>
        </aside>
      </div>

      {/* Exam Grid True Full Screen Theater Overlay */}
      <RampFullscreenOverlay
        isOpen={isGridFullScreen}
        mode="exam_grid"
        onClose={() => setIsGridFullScreen(false)}
        title="Exam Grid: Full Screen"
        subtitle={axisSubtitle}
      >
        <ExamGridPlotter
          xAxis={xAxisConfig}
          yAxis={yAxisConfig}
          dataPoints={activePoints}
          anomalyPoints={activeAnomalies}
          bestFitPoints={activeBestFit}
          highlightedKey={highlightedIvValue ? `row-${highlightedIvValue.toFixed(2)}` : null}
          onToggleAnomaly={handleGridAnomalyToggle}
          controlsPosition="bottom"
        />
      </RampFullscreenOverlay>
    </div>
  );
}
