import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
  lazy,
  Suspense,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Play,
  RotateCcw,
  Trash2,
  Timer,
  Radio,
  Layers,
  Box,
  Lock,
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import RampBench2D from './RampBench2D';
import RampLabGraphs from './RampLabGraphs';
import ScannableMarkdown from '../lesson/ScannableMarkdown';
import InteractiveTutor from '../InteractiveTutor';
import {
  RAMP_LENGTH_M,
  RAMP_HEIGHT_PRESETS_M,
  TRACK_DISTANCE_PRESETS_M,
  DEFAULT_CARD_LENGTH_M,
  CONTROL_VARIABLES_BASE,
  computeAcceleration,
  computeIdealRun,
  sampleRunTelemetry,
  sampleInstantMotion,
  simulateTrialTiming,
  computeTrialRowStats,
  buildVmrTutorContext,
} from '../../lib/rampLabPhysics';

// Code-split Variant B so opening Variant A downloads 0 KB of Three.js
const RampBench3D = lazy(() => import('./RampBench3D'));

const CHAPTER_1_ID = 'b95f8fac-355e-4037-bc1f-2d3b2bf77140';

function createInitialRows(ivMode) {
  const presets = ivMode === 'distance' ? TRACK_DISTANCE_PRESETS_M : RAMP_HEIGHT_PRESETS_M;
  return presets.map((ivValue) => ({
    ivValue,
    trials: [],
    excludedIndices: [],
  }));
}

function detectPrefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function ThreeFallback() {
  return (
    <div
      className="w-full h-[340px] sm:h-[385px] bg-[#07090D] border border-[#1F1F1F] rounded-lg flex flex-col items-center justify-center gap-3 p-6"
      role="status"
      aria-label="Loading Variant B 3D procedural ramp"
    >
      <div className="w-44 h-[2px] bg-[#1F1F1F] overflow-hidden rounded-sm">
        <div className="h-full w-1/2 bg-[#00D4AA]" />
      </div>
      <span className="font-studio-mono text-xs text-[#9CA3AF]">
        Loading procedural 3D WebGL2 bench...
      </span>
    </div>
  );
}

/**
 * Admin-gated Spec 1.5 Ramp & Motion Lab Prototype (/dev/ramp-lab).
 * Compares Variant A (2D SVG Bench) and Variant B (3D Procedural Three.js Ramp)
 * for tablet classroom QA with live d-t/v-t graphs, Edexcel multi-trial table,
 * anomaly circling, constant-ratio check, and VMR AI Tutor debrief.
 */
export default function RampLabPrototype({ session = null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialVariant = (searchParams.get('variant') || 'a').toLowerCase() === 'b' ? 'b' : 'a';

  const [variant, setVariant] = useState(initialVariant);
  const [ivMode, setIvMode] = useState('height'); // 'height' | 'distance'
  const [rampHeightM, setRampHeightM] = useState(0.2);
  const [trackDistanceM, setTrackDistanceM] = useState(0.8);
  const [timingMode, setTimingMode] = useState('stopwatch'); // 'stopwatch' | 'light_gates'
  const [injectAnomalyNext, setInjectAnomalyNext] = useState(false);
  const [activeGraph, setActiveGraph] = useState('d-t'); // 'd-t' | 'v-t'

  const [rows, setRows] = useState(() => createInitialRows('height'));
  const [confirmClear, setConfirmClear] = useState(false);
  const [isTutorOpen, setIsTutorOpen] = useState(false);
  const [tutorPrompt, setTutorPrompt] = useState(null);

  const [isRunning, setIsRunning] = useState(false);
  const [currentMotion, setCurrentMotion] = useState({
    t: 0,
    s: 0,
    v: 0,
    progress: 0,
    totalTimeS: 1,
    isFinished: false,
  });
  const [statusNote, setStatusNote] = useState(
    'Select a preset value, then tap Release Car (Record Trial) to collect three repeat timings.'
  );

  const [reducedMotion, setReducedMotion] = useState(detectPrefersReducedMotion);
  const motionRef = useRef(currentMotion);
  const rafRef = useRef(0);
  const seedCounterRef = useRef(1);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev) => setReducedMotion(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const acceleration = useMemo(
    () => computeAcceleration(rampHeightM, RAMP_LENGTH_M),
    [rampHeightM]
  );

  const idealRun = useMemo(
    () => computeIdealRun(trackDistanceM, acceleration, DEFAULT_CARD_LENGTH_M),
    [trackDistanceM, acceleration]
  );

  const telemetry = useMemo(
    () => sampleRunTelemetry(trackDistanceM, acceleration, 40),
    [trackDistanceM, acceleration]
  );

  const activeIvValue = ivMode === 'distance' ? trackDistanceM : rampHeightM;
  const ivPresets = ivMode === 'distance' ? TRACK_DISTANCE_PRESETS_M : RAMP_HEIGHT_PRESETS_M;

  const stopAnimation = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setIsRunning(false);
  }, []);

  const resetRun = useCallback(() => {
    stopAnimation();
    const zeroMotion = {
      t: 0,
      s: 0,
      v: 0,
      progress: 0,
      totalTimeS: idealRun.totalTimeS,
      isFinished: false,
    };
    motionRef.current = zeroMotion;
    setCurrentMotion(zeroMotion);
  }, [stopAnimation, idealRun.totalTimeS]);

  const handleSwitchVariant = useCallback(
    (next) => {
      const safe = next === 'b' ? 'b' : 'a';
      setVariant(safe);
      setSearchParams({ variant: safe }, { replace: true });
    },
    [setSearchParams]
  );

  const handleSwitchIvMode = useCallback(
    (nextMode) => {
      if (nextMode === ivMode) return;
      stopAnimation();
      setIvMode(nextMode);
      setRows(createInitialRows(nextMode));
      setConfirmClear(false);
      if (nextMode === 'height') {
        setRampHeightM(0.2);
        setTrackDistanceM(0.8);
      } else {
        setRampHeightM(0.2);
        setTrackDistanceM(0.8);
      }
      const zero = { t: 0, s: 0, v: 0, progress: 0, totalTimeS: 1, isFinished: false };
      motionRef.current = zero;
      setCurrentMotion(zero);
      setStatusNote(
        nextMode === 'height'
          ? 'IV set to Ramp height h (5 values). Distance s is locked at 0.80 m.'
          : 'IV set to Track distance s (5 values). Ramp height h is locked at 0.20 m.'
      );
    },
    [ivMode, stopAnimation]
  );

  const handleSelectIvValue = useCallback(
    (val) => {
      stopAnimation();
      if (ivMode === 'distance') {
        setTrackDistanceM(val);
      } else {
        setRampHeightM(val);
      }
      const zero = { t: 0, s: 0, v: 0, progress: 0, totalTimeS: 1, isFinished: false };
      motionRef.current = zero;
      setCurrentMotion(zero);
    },
    [ivMode, stopAnimation]
  );

  const handleSwitchTimingMode = useCallback(
    (nextTiming) => {
      if (nextTiming === timingMode) return;
      stopAnimation();
      setTimingMode(nextTiming);
      setRows(createInitialRows(ivMode));
      setInjectAnomalyNext(false);
      const zero = { t: 0, s: 0, v: 0, progress: 0, totalTimeS: 1, isFinished: false };
      motionRef.current = zero;
      setCurrentMotion(zero);
      setStatusNote(
        nextTiming === 'light_gates'
          ? 'Light gates active with 0.10 m card strip. Table cleared for electronic precision.'
          : 'Handheld stopwatch active. Table cleared to compare manual timing scatter.'
      );
    },
    [timingMode, ivMode, stopAnimation]
  );

  const logTrialIntoActiveRow = useCallback(
    (ivVal, idealT, mode, shouldInjectAnomaly) => {
      seedCounterRef.current += 1;
      const result = simulateTrialTiming({
        idealTimeS: idealT,
        timingMode: mode,
        seed: seedCounterRef.current,
        injectAnomaly: mode === 'stopwatch' && shouldInjectAnomaly,
      });

      let recordedIndex = 0;
      setRows((prev) =>
        prev.map((row) => {
          if (Math.abs(row.ivValue - ivVal) > 1e-4) return row;
          if (row.trials.length >= 3) {
            // Overwrite oldest slot cleanly after 3 repeats so users can re-run any row
            recordedIndex = 3;
            const trimmed = [...row.trials.slice(0, 2), result];
            return { ...row, trials: trimmed };
          }
          recordedIndex = row.trials.length + 1;
          return { ...row, trials: [...row.trials, result] };
        })
      );

      if (shouldInjectAnomaly && mode === 'stopwatch') {
        setInjectAnomalyNext(false);
      }

      const dp = result.decimals;
      setStatusNote(
        result.causeTag
          ? `Logged trial t${recordedIndex} = ${result.timeS.toFixed(dp)} s (${result.causeTag}). Tap the cell in the table to circle and omit this anomaly.`
          : `Logged trial t${recordedIndex} = ${result.timeS.toFixed(dp)} s at ${ivMode === 'distance' ? `s = ${ivVal.toFixed(2)} m` : `h = ${ivVal.toFixed(2)} m`}.`
      );
    },
    [ivMode]
  );

  const handleReleaseAndRecord = useCallback(() => {
    stopAnimation();
    const runDist = trackDistanceM;
    const runAcc = acceleration;
    const runIdeal = idealRun;
    const targetIv = activeIvValue;
    const mode = timingMode;
    const injectNow = injectAnomalyNext;

    if (reducedMotion) {
      const endMotion = sampleInstantMotion(runDist, runAcc, runIdeal.totalTimeS);
      motionRef.current = endMotion;
      setCurrentMotion(endMotion);
      logTrialIntoActiveRow(targetIv, runIdeal.totalTimeS, mode, injectNow);
      return;
    }

    setIsRunning(true);
    const startMs = performance.now();

    const step = (now) => {
      const elapsedS = (now - startMs) / 1000;
      const sample = sampleInstantMotion(runDist, runAcc, elapsedS);
      motionRef.current = sample;
      setCurrentMotion(sample);

      if (sample.isFinished) {
        rafRef.current = 0;
        setIsRunning(false);
        logTrialIntoActiveRow(targetIv, runIdeal.totalTimeS, mode, injectNow);
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [
    stopAnimation,
    trackDistanceM,
    acceleration,
    idealRun,
    activeIvValue,
    timingMode,
    injectAnomalyNext,
    reducedMotion,
    logTrialIntoActiveRow,
  ]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleToggleExcludeCell = useCallback((ivValue, trialIdx) => {
    setRows((prev) =>
      prev.map((row) => {
        if (Math.abs(row.ivValue - ivValue) > 1e-4) return row;
        const exists = row.excludedIndices.includes(trialIdx);
        const nextExcluded = exists
          ? row.excludedIndices.filter((i) => i !== trialIdx)
          : [...row.excludedIndices, trialIdx];
        return { ...row, excludedIndices: nextExcluded };
      })
    );
  }, []);

  const rowStatsList = useMemo(
    () =>
      rows.map((row) => {
        const rowDist = ivMode === 'distance' ? row.ivValue : trackDistanceM;
        const stats = computeTrialRowStats(
          row.trials,
          row.excludedIndices,
          rowDist,
          timingMode,
          DEFAULT_CARD_LENGTH_M
        );
        return { row, rowDist, stats };
      }),
    [rows, ivMode, trackDistanceM, timingMode]
  );

  const vmrContext = useMemo(
    () =>
      buildVmrTutorContext({
        ivMode,
        timingMode,
        activeGraph,
        rampHeightM,
        trackDistanceM,
        rampLengthM: RAMP_LENGTH_M,
        cardLengthM: DEFAULT_CARD_LENGTH_M,
        rows,
      }),
    [ivMode, timingMode, activeGraph, rampHeightM, trackDistanceM, rows]
  );

  const handleOpenTutorDebrief = useCallback(() => {
    setIsTutorOpen(true);
    setTutorPrompt(vmrContext.suggestedPrompt);
  }, [vmrContext.suggestedPrompt]);

  const decimals = timingMode === 'light_gates' ? 3 : 2;
  const hasAnyTrial = rows.some((r) => r.trials.length > 0);
  const completedRatioRows = rowStatsList.filter((item) => item.stats.sOverT2 !== null);

  return (
    <div className="min-h-dvh bg-[#050505] text-[#F5F5F5] pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#050505]/95 border-b border-[#1F1F1F] backdrop-blur-md">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/dashboard"
              className="min-h-[44px] px-3 rounded-md bg-[#0D0D0D] border border-[#1F1F1F] hover:border-[#00D4AA]/45 text-[#D1D5DB] hover:text-[#FFFFFF] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Studio</span>
            </Link>

            <div>
              <h1 className="font-studio-display text-base sm:text-lg font-semibold text-[#FFFFFF] text-balance">
                Spec 1.5 Ramp &amp; Motion Lab
              </h1>
              <p className="font-studio-mono text-[11px] text-[#9CA3AF]">
                Admin Tablet QA Prototype · /dev/ramp-lab
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Variant Switcher */}
            <div
              role="tablist"
              aria-label="Bench visual variant"
              className="flex items-center bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-1 gap-1"
            >
              <button
                type="button"
                id="variant-tab-a"
                role="tab"
                aria-selected={variant === 'a'}
                onClick={() => handleSwitchVariant('a')}
                className={[
                  'ramp-lab-tab min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                  variant === 'a' ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
                ].join(' ')}
              >
                <Layers className="w-4 h-4 text-[#00D4AA]" aria-hidden="true" />
                <span>Variant A: 2D SVG Bench</span>
              </button>

              <button
                type="button"
                id="variant-tab-b"
                role="tab"
                aria-selected={variant === 'b'}
                onClick={() => handleSwitchVariant('b')}
                className={[
                  'ramp-lab-tab min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                  variant === 'b' ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
                ].join(' ')}
              >
                <Box className="w-4 h-4 text-[#6C5CE7]" aria-hidden="true" />
                <span>Variant B: 3D Procedural Ramp</span>
              </button>
            </div>

            {/* IV Mode Toggle */}
            <div
              role="group"
              aria-label="Independent variable selector"
              className="flex items-center bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-1 gap-1"
            >
              <button
                type="button"
                aria-pressed={ivMode === 'height'}
                onClick={() => handleSwitchIvMode('height')}
                className={[
                  'min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                  ivMode === 'height'
                    ? 'bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/40'
                    : 'text-[#9CA3AF] hover:text-[#F5F5F5] border border-transparent',
                ].join(' ')}
              >
                Vary Ramp Height h
              </button>
              <button
                type="button"
                aria-pressed={ivMode === 'distance'}
                onClick={() => handleSwitchIvMode('distance')}
                className={[
                  'min-h-[44px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                  ivMode === 'distance'
                    ? 'bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/40'
                    : 'text-[#9CA3AF] hover:text-[#F5F5F5] border border-transparent',
                ].join(' ')}
              >
                Vary Distance s
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Apparatus & Controls Bar */}
        <section
          aria-label="Apparatus and experimental controls"
          className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-4 space-y-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* 5 Edexcel IV Presets */}
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-studio-display text-xs uppercase tracking-wider font-semibold text-[#00D4AA]">
                  Independent Variable (5 Preset Values)
                </span>
                <span className="font-studio-mono text-xs text-[#9CA3AF]">
                  {ivMode === 'height'
                    ? `Active h = ${rampHeightM.toFixed(2)} m`
                    : `Active s = ${trackDistanceM.toFixed(2)} m`}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2" role="group" aria-label="Preset IV values">
                {ivPresets.map((val) => {
                  const selected = Math.abs(activeIvValue - val) < 1e-4;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectIvValue(val)}
                      className={[
                        'min-h-[44px] px-2 py-2 rounded-md border font-studio-mono tabular-nums text-xs font-semibold transition-colors',
                        selected
                          ? 'bg-[#00D4AA] text-[#050505] border-[#00D4AA]'
                          : 'bg-[#0A0A0A] text-[#E5E7EB] border-[#1F1F1F] hover:border-[#00D4AA]/45',
                      ].join(' ')}
                    >
                      {val.toFixed(2)} m
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Timing Mode Toggle + Inject Anomaly */}
            <div className="lg:col-span-4 space-y-2">
              <span className="font-studio-display text-xs uppercase tracking-wider font-semibold text-[#F5F5F5]">
                Timing Apparatus
              </span>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Timing mode">
                <button
                  type="button"
                  aria-pressed={timingMode === 'stopwatch'}
                  onClick={() => handleSwitchTimingMode('stopwatch')}
                  className={[
                    'min-h-[44px] px-3 py-2 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors',
                    timingMode === 'stopwatch'
                      ? 'bg-[#141414] border-[#00D4AA]/55 text-[#FFFFFF]'
                      : 'bg-[#0A0A0A] border-[#1F1F1F] text-[#9CA3AF]',
                  ].join(' ')}
                >
                  <Timer className="w-4 h-4 text-[#00D4AA]" aria-hidden="true" />
                  <span>Handheld Stopwatch</span>
                </button>

                <button
                  type="button"
                  aria-pressed={timingMode === 'light_gates'}
                  onClick={() => handleSwitchTimingMode('light_gates')}
                  className={[
                    'min-h-[44px] px-3 py-2 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors',
                    timingMode === 'light_gates'
                      ? 'bg-[#141414] border-[#00D4AA]/55 text-[#FFFFFF]'
                      : 'bg-[#0A0A0A] border-[#1F1F1F] text-[#9CA3AF]',
                  ].join(' ')}
                >
                  <Radio className="w-4 h-4 text-[#FF6B35]" aria-hidden="true" />
                  <span>Light Gates (0.10 m)</span>
                </button>
              </div>

              {timingMode === 'stopwatch' && (
                <label className="min-h-[44px] px-3 py-1.5 rounded-md bg-[#0A0A0A] border border-[#1F1F1F] flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-[#C8CDD5] inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#FF6B35]" aria-hidden="true" />
                    <span>Inject Anomaly on Next Run</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={injectAnomalyNext}
                    onChange={(e) => setInjectAnomalyNext(e.target.checked)}
                    className="w-5 h-5 accent-[#FF6B35]"
                  />
                </label>
              )}
            </div>

            {/* Action Buttons */}
            <div className="lg:col-span-3 space-y-2">
              <span className="font-studio-display text-xs uppercase tracking-wider font-semibold text-[#F5F5F5]">
                Run Actions
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleReleaseAndRecord}
                  disabled={isRunning}
                  className="min-h-[48px] flex-1 px-4 py-2 rounded-md bg-[#00D4AA] hover:bg-[#00E5B8] disabled:opacity-50 text-[#050505] font-studio-display text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Release Car (Record Trial)</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={resetRun}
                  className="min-h-[44px] px-3 py-1.5 rounded-md bg-[#141414] hover:bg-[#1C1C1C] border border-[#24262B] text-xs font-medium text-[#E5E7EB] inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Run</span>
                </button>

                {!confirmClear ? (
                  <button
                    type="button"
                    disabled={!hasAnyTrial}
                    onClick={() => setConfirmClear(true)}
                    className="min-h-[44px] px-3 py-1.5 rounded-md bg-[#141414] hover:bg-[#1C1C1C] disabled:opacity-40 border border-[#24262B] text-xs font-medium text-[#9CA3AF] hover:text-[#F5F5F5] inline-flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear Table</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRows(createInitialRows(ivMode));
                      setConfirmClear(false);
                      resetRun();
                      setStatusNote('Table cleared. Ready for a fresh investigation.');
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-md bg-[#EF4444]/20 border border-[#EF4444]/50 text-xs font-semibold text-[#FCA5A5]"
                  >
                    Confirm Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Control Variables Locked Strip */}
          <div className="pt-2 border-t border-[#1F1F1F] flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-studio-mono text-[10.5px] uppercase tracking-wider text-[#00D4AA]">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>Control Variables Locked:</span>
            </span>
            {[
              ...CONTROL_VARIABLES_BASE,
              ivMode === 'height'
                ? `Constant distance s = ${trackDistanceM.toFixed(2)} m`
                : `Constant ramp height h = ${rampHeightM.toFixed(2)} m`,
            ].map((ctrl) => (
              <span
                key={ctrl}
                className="px-2.5 py-1 rounded bg-[#0A0A0A] border border-[#1F1F1F] text-[11.5px] text-[#C8CDD5]"
              >
                {ctrl}
              </span>
            ))}
          </div>

          {/* Run Progress Bar & Status Line */}
          <div className="space-y-1.5">
            <div
              role="progressbar"
              aria-label="Toy car run progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round((currentMotion.progress || 0) * 100)}
              className="h-[2px] w-full bg-[#1A1A1A] overflow-hidden"
            >
              <div
                className="h-full bg-[#00D4AA]"
                style={{ width: `${Math.round((currentMotion.progress || 0) * 100)}%` }}
              />
            </div>
            <p role="status" aria-live="polite" className="text-xs text-[#C8CDD5]">
              {statusNote}
            </p>
          </div>
        </section>

        {/* Bench Viewport + Synchronized Live Graphs */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div
            className="lg:col-span-7"
            role="tabpanel"
            aria-labelledby={variant === 'a' ? 'variant-tab-a' : 'variant-tab-b'}
          >
            {variant === 'a' ? (
              <RampBench2D
                rampHeightM={rampHeightM}
                rampLengthM={RAMP_LENGTH_M}
                trackDistanceM={trackDistanceM}
                timingMode={timingMode}
                cardLengthM={DEFAULT_CARD_LENGTH_M}
                currentMotion={currentMotion}
                idealRun={idealRun}
                reducedMotion={reducedMotion}
              />
            ) : (
              <Suspense fallback={<ThreeFallback />}>
                <RampBench3D
                  rampHeightM={rampHeightM}
                  rampLengthM={RAMP_LENGTH_M}
                  trackDistanceM={trackDistanceM}
                  timingMode={timingMode}
                  cardLengthM={DEFAULT_CARD_LENGTH_M}
                  currentMotion={currentMotion}
                  motionRef={motionRef}
                  onFallbackTo2D={() => handleSwitchVariant('a')}
                />
              </Suspense>
            )}
          </div>

          <div className="lg:col-span-5">
            <RampLabGraphs
              activeGraph={activeGraph}
              onSelectGraph={setActiveGraph}
              telemetry={telemetry}
              currentMotion={currentMotion}
              idealRun={idealRun}
              trackDistanceM={trackDistanceM}
              acceleration={acceleration}
            />
          </div>
        </div>

        {/* Edexcel Exam-Format Multi-Trial Results Table */}
        <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1F1F1F] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="edexcel-results-heading"
                className="font-studio-display text-sm font-semibold text-[#FFFFFF]"
              >
                Edexcel Results Table (Tap Any Trial Cell to Circle and Omit an Anomaly)
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Units appear in column headings only, with consistent decimal places across all cells.
              </p>
            </div>
            <span className="font-studio-mono text-[11px] text-[#00D4AA]">
              Precision: {decimals} d.p. ({timingMode === 'light_gates' ? 'Light Gates' : 'Stopwatch'})
            </span>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="edexcel-results-heading"
            className="ramp-trials-table-wrap"
          >
            <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
              <thead>
                <tr className="bg-[#0D0D0D] border-b border-[#00D4AA] text-[#FFFFFF] font-studio-mono text-[11px]">
                  <th scope="col" className="py-2.5 px-3">
                    {ivMode === 'distance' ? 'Distance / m' : 'Ramp height / m'}
                  </th>
                  <th scope="col" className="py-2.5 px-3">t₁ / s</th>
                  <th scope="col" className="py-2.5 px-3">t₂ / s</th>
                  <th scope="col" className="py-2.5 px-3">t₃ / s</th>
                  <th scope="col" className="py-2.5 px-3">Mean time / s</th>
                  <th scope="col" className="py-2.5 px-3">Average speed / m/s</th>
                  <th scope="col" className="py-2.5 px-3">Acceleration / m/s²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F1F1F] font-studio-mono tabular-nums">
                {rowStatsList.map(({ row, stats }) => {
                  const isActiveRow = Math.abs(row.ivValue - activeIvValue) < 1e-4;
                  return (
                    <tr
                      key={row.ivValue}
                      className={[
                        'transition-colors',
                        isActiveRow
                          ? 'bg-[#00D4AA]/[0.06]'
                          : 'bg-[#050505] even:bg-[#0D0D0D]',
                      ].join(' ')}
                    >
                      <th scope="row" className="py-2 px-3 font-semibold text-[#FFFFFF]">
                        <button
                          type="button"
                          onClick={() => handleSelectIvValue(row.ivValue)}
                          className="min-h-[44px] px-2 rounded text-left hover:text-[#00D4AA] transition-colors"
                          aria-label={`Select ${ivMode === 'distance' ? 'distance' : 'ramp height'} ${row.ivValue.toFixed(2)} metres`}
                        >
                          {row.ivValue.toFixed(2)}
                        </button>
                      </th>

                      {[0, 1, 2].map((slotIdx) => {
                        const tr = row.trials[slotIdx];
                        if (!tr) {
                          return (
                            <td key={slotIdx} className="py-2 px-3 text-[#6B7280]">
                              .
                            </td>
                          );
                        }
                        const isExcluded = row.excludedIndices.includes(slotIdx);
                        const isSuggested = stats.suggestedAnomalyIndices.includes(slotIdx);
                        return (
                          <td key={slotIdx} className="py-1.5 px-2">
                            <button
                              type="button"
                              onClick={() => handleToggleExcludeCell(row.ivValue, slotIdx)}
                              aria-pressed={isExcluded}
                              title={
                                tr.causeTag
                                  ? `${tr.causeTag}. Tap to toggle anomaly exclusion.`
                                  : 'Tap to circle and omit as an anomaly'
                              }
                              className={[
                                'min-h-[44px] min-w-[60px] px-2.5 py-1 rounded-md border text-center transition-colors',
                                isExcluded
                                  ? 'border-[#FF6B35] bg-[#FF6B35]/15 text-[#FF6B35] line-through ring-2 ring-[#FF6B35]/45'
                                  : isSuggested
                                    ? 'border-[#FF6B35]/60 bg-[#FF6B35]/10 text-[#FFFFFF]'
                                    : 'border-[#1F1F1F] bg-[#0A0A0A] text-[#F5F5F5] hover:border-[#00D4AA]/45',
                              ].join(' ')}
                            >
                              {tr.timeS.toFixed(decimals)}
                            </button>
                          </td>
                        );
                      })}

                      <td className="py-2 px-3 text-[#00D4AA] font-semibold">
                        {stats.meanTimeS !== null ? stats.meanTimeS.toFixed(decimals) : '.'}
                      </td>
                      <td className="py-2 px-3 text-[#F5F5F5]">
                        {stats.averageSpeedMs !== null ? stats.averageSpeedMs.toFixed(2) : '.'}
                      </td>
                      <td className="py-2 px-3 text-[#F5F5F5]">
                        {stats.accelerationMs2 !== null ? stats.accelerationMs2.toFixed(2) : '.'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Expandable Constant-Ratio Check (<details>) */}
          <div className="px-4 py-3 border-t border-[#1F1F1F] bg-[#0A0A0A]">
            <details className="studio-disclosure">
              <summary className="min-h-[44px] font-studio-display text-xs sm:text-[13px] font-semibold text-[#F5F5F5]">
                Constant-Ratio Formula Check (s / t² across 2+ rows)
              </summary>
              <div className="pt-2 pb-1 space-y-2.5">
                <ScannableMarkdown variant="tutor">
                  {`- **Uniform acceleration check:** Calculate $\\dfrac{s}{t^2}$ across two or more rows at constant ramp height.\n- **Exam rule:** If $\\dfrac{s}{t^2}$ stays nearly constant across rows, the toy car moves with uniform acceleration ($v^2 = u^2 + 2as$).`}
                </ScannableMarkdown>

                {completedRatioRows.length === 0 ? (
                  <p className="text-xs text-[#9CA3AF]">
                    Record at least 2 rows to inspect the live ratio values.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {completedRatioRows.map(({ row, stats }) => (
                      <div
                        key={row.ivValue}
                        className="px-3 py-1.5 rounded bg-[#0D0D0D] border border-[#1F1F1F] font-studio-mono text-xs text-[#E5E7EB]"
                      >
                        {ivMode === 'distance' ? `s=${row.ivValue.toFixed(2)}m` : `h=${row.ivValue.toFixed(2)}m`}:{' '}
                        <span className="text-[#00D4AA] font-semibold">
                          {stats.sOverT2.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </details>
          </div>
        </section>

        {/* VMR (Vary, Measure, Repeat) AO3 Debrief + AI Tutor Drawer */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-studio-display text-base font-semibold text-[#FFFFFF]">
                VMR (Vary, Measure, Repeat) AO3 Exam Debrief
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Check every Spec 1.5 marking point, then open the Socratic AI Tutor drawer.
              </p>
            </div>

            <button
              type="button"
              onClick={() => (isTutorOpen ? setIsTutorOpen(false) : handleOpenTutorDebrief())}
              aria-expanded={isTutorOpen}
              className="min-h-[48px] px-4 py-2 rounded-md bg-[#00D4AA]/15 hover:bg-[#00D4AA]/25 border border-[#00D4AA]/45 text-[#00D4AA] font-studio-display text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Bot className="w-4 h-4" aria-hidden="true" />
              <span>Debrief with AI Tutor</span>
              {isTutorOpen ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Vary */}
            <article className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-4 space-y-2.5">
              <div className="font-studio-mono text-[11px] uppercase tracking-wider font-semibold text-[#00D4AA]">
                1. Vary
              </div>
              <ScannableMarkdown variant="tutor">
                {`- **Independent variable:** Change either ramp height $h$ or distance $s$ across at least 5 values.\n- **Fair test:** Release the same toy car from rest ($u = 0\\text{ m/s}$) at the same fiducial mark.`}
              </ScannableMarkdown>
              <details className="studio-disclosure pt-1 border-t border-[#1F1F1F]">
                <summary className="min-h-[40px] text-xs font-medium text-[#C8CDD5]">
                  Quick Check: Why hold the ruler vertical?
                </summary>
                <p className="pt-1.5 text-xs text-[#C8CDD5] leading-relaxed">
                  Use a set square against the bench so the metre ruler stays perpendicular and measures true vertical height h.
                </p>
              </details>
            </article>

            {/* 2. Measure */}
            <article className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-4 space-y-2.5">
              <div className="font-studio-mono text-[11px] uppercase tracking-wider font-semibold text-[#00D4AA]">
                2. Measure
              </div>
              <ScannableMarkdown variant="tutor">
                {`- **Average speed:** Measure $s$ with a metre ruler and $t$ with a stopwatch for $v = \\dfrac{s}{t}$.\n- **Acceleration:** Use $a = \\dfrac{v - u}{t}$ or light gates timing a $0.10\\text{ m}$ card strip.\n- **Alignment:** Read the ruler at eye level and align the front of the car to each mark.`}
              </ScannableMarkdown>
              <details className="studio-disclosure pt-1 border-t border-[#1F1F1F]">
                <summary className="min-h-[40px] text-xs font-medium text-[#C8CDD5]">
                  Quick Check: Why switch to light gates?
                </summary>
                <p className="pt-1.5 text-xs text-[#C8CDD5] leading-relaxed">
                  Light gates and a data logger time the card strip automatically and remove human reaction-time error.
                </p>
              </details>
            </article>

            {/* 3. Repeat */}
            <article className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-4 space-y-2.5">
              <div className="font-studio-mono text-[11px] uppercase tracking-wider font-semibold text-[#FF6B35]">
                3. Repeat
              </div>
              <ScannableMarkdown variant="tutor">
                {`- **Reliability:** Repeat timings at least 3 times, circle and omit anomalies, then calculate the mean.\n- **Specific cause:** Name a clear error such as stopping the stopwatch late, never vague "human error".`}
              </ScannableMarkdown>
              <details className="studio-disclosure pt-1 border-t border-[#1F1F1F]">
                <summary className="min-h-[40px] text-xs font-medium text-[#C8CDD5]">
                  Quick Check: How do you treat an outlier?
                </summary>
                <p className="pt-1.5 text-xs text-[#C8CDD5] leading-relaxed">
                  Circle the anomalous time, exclude it from the sum, and divide by the remaining number of valid repeats.
                </p>
              </details>
            </article>
          </div>

          {/* Collapsible Live AI Tutor Panel */}
          {isTutorOpen && (
            <div className="bg-[#0D0D0D] border border-[#00D4AA]/35 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#1F1F1F] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#00D4AA]" aria-hidden="true" />
                  <span className="font-studio-display text-sm font-semibold text-[#FFFFFF]">
                    Spec 1.5 VMR AI Tutor Debrief
                  </span>
                </div>
                <span className="font-studio-mono text-[11px] text-[#9CA3AF]">
                  Synced: {vmrContext.recordedRows.length} row(s) · {vmrContext.flaggedAnomalies.length} anomaly flag(s)
                </span>
              </div>
              <div className="h-[420px] flex flex-col">
                <InteractiveTutor
                  chapterId={CHAPTER_1_ID}
                  user={session?.user || null}
                  isTeacherMode={false}
                  focus={{
                    focused_chunk: 'Spec 1.5 Ramp Practical VMR Debrief',
                  }}
                  interactiveState={vmrContext.interactiveState}
                  suggestedPrompt={tutorPrompt}
                  onClearSuggestedPrompt={() => setTutorPrompt(null)}
                />
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
