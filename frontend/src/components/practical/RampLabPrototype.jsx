import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
  useId,
  lazy,
  Suspense,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  ClipboardCheck,
  X,
  HelpCircle,
  ChevronDown,
  Maximize2,
  Minimize2,
  Check,
  FileText,
  ChevronUp,
  Video,
} from 'lucide-react';
import RampBench2D from './RampBench2D';
import RampLabGraphs from './RampLabGraphs';
import ExamGridPlotter from './ExamGridPlotter';
import InteractiveBriefingVideo from './InteractiveBriefingVideo';
import PracticalMethodSheet from './PracticalMethodSheet';
import StudioShell from '../studio/StudioShell';
import StudioTopBar from '../studio/StudioTopBar';
import IconRail from '../studio/IconRail';
import { MEDIA_CONFIG, parseVttCues } from '../../lib/practicalMediaConfig';
import ScannableMarkdown from '../lesson/ScannableMarkdown';
import InteractiveTutor from '../InteractiveTutor';
import { usePopoverFallback } from '../../lib/usePopoverFallback';
import {
  RAMP_LENGTH_M,
  RAMP_HEIGHT_PRESETS_M,
  TRACK_DISTANCE_PRESETS_M,
  DEFAULT_CARD_LENGTH_M,
  CONTROL_VARIABLES_BASE,
  computeAcceleration,
  computeIdealRun,
  computeCoastThroughRun,
  sampleRunTelemetry,
  sampleCoastThroughMotion,
  simulateTrialTiming,
  computeTrialRowStats,
  buildGraphPlotModel,
  buildVmrTutorContext,
  buildContextualTutorTriggers,
} from '../../lib/rampLabPhysics';

// Code-split Variant B so opening Variant A downloads 0 KB of Three.js
const RampBench3D = lazy(() => import('./RampBench3D'));

const CHAPTER_1_UNIT_ID = '2cf312d3-0f4b-4339-84f3-97b10b2907ea';
const CHAPTER_1_ID = 'b95f8fac-355e-4037-bc1f-2d3b2bf77140';

function createInitialRows(ivMode) {
  const presets = ivMode === 'distance' ? TRACK_DISTANCE_PRESETS_M : RAMP_HEIGHT_PRESETS_M;
  return presets.map((ivValue) => ({
    ivValue,
    trials: [],
    excludedIndices: [],
  }));
}

function createZeroMotion(totalTimeS = 1, bumperTimeS = totalTimeS) {
  return {
    t: 0,
    s: 0,
    v: 0,
    benchSpeedMs: 0,
    physicalTravelM: 0,
    progress: 0,
    bumperProgress: 0,
    totalTimeS,
    bumperTimeS,
    hasCrossedFinish: false,
    hasHitBumper: false,
    isFinished: false,
  };
}

function ThreeFallback() {
  return (
    <div
      className="w-full h-full min-h-[300px] bg-[#07090D] border border-[#1F1F1F] rounded-lg flex flex-col items-center justify-center gap-3 p-6"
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
 * Full-width single-frame cockpit at 100% zoom with imperative requestAnimationFrame
 * physics playback (1x / 0.5x), exam-authentic graph anomaly circling synced with
 * the Edexcel Results Table, and a side-by-side collapsible AI Tutor / VMR dock.
 */
export default function RampLabPrototype({
  session = null,
  embeddedInStudio = false,
  practicalResource = null,
  chapterTitle = 'Movement and Position',
  isTeacherMode: propTeacherMode = false,
  isTutorOpen: propTutorOpen = false,
  onSyncTutor = null,
  onReturnToChapter = null,
  onOpenTutor = null,
  onToggleTutor = null,
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawVariantParam = (searchParams.get('variant') || 'b').toLowerCase();
  const initialVariant = rawVariantParam === 'c' ? 'c' : rawVariantParam === 'a' ? 'a' : 'b';
  const rawModeParam = (searchParams.get('mode') || 'guided').toLowerCase();
  const initialLabMode = rawModeParam === 'audit' ? 'audit' : 'guided';

  const [variant, setVariant] = useState(initialVariant);
  const rawStepParam = Number(searchParams.get('step') || (initialLabMode === 'audit' ? 4 : 2));
  const [activeStep, setActiveStep] = useState(
    [1, 2, 3, 4].includes(rawStepParam) ? rawStepParam : 2
  );
  const [completedSteps, setCompletedSteps] = useState(() => new Set());
  const [methodSheetOpen, setMethodSheetOpen] = useState(false);
  const [plottingVideoOpen, setPlottingVideoOpen] = useState(false);
  const [plottingVideoAvailable, setPlottingVideoAvailable] = useState(false);
  const [plottingVideoError, setPlottingVideoError] = useState(false);
  const [plottingVttCues, setPlottingVttCues] = useState([]);
  const [localTeacherMode, setLocalTeacherMode] = useState(propTeacherMode);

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
  const [exp01Votes, setExp01Votes] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('eduvle_exp01_votes') || 'null');
      if (saved && typeof saved.sculta === 'number') return saved;
    } catch {
      // ignore storage errors
    }
    return { svg2d: 0, classic3d: 0, sculta: 0 };
  });
  const [myExp01Vote, setMyExp01Vote] = useState(() => {
    try {
      return localStorage.getItem('eduvle_exp01_my_vote') || null;
    } catch {
      return null;
    }
  });

  const handleCastExp01Vote = useCallback(
    (choice) => {
      if (myExp01Vote === choice) return;
      const prevVote = myExp01Vote;
      setMyExp01Vote(choice);
      setExp01Votes((prev) => {
        const next = { ...prev };
        if (prevVote && next[prevVote] > 0) next[prevVote] -= 1;
        next[choice] = (next[choice] || 0) + 1;
        try {
          localStorage.setItem('eduvle_exp01_votes', JSON.stringify(next));
          localStorage.setItem('eduvle_exp01_my_vote', choice);
        } catch {
          // ignore storage errors
        }
        return next;
      });
    },
    [myExp01Vote]
  );
  const [labMode, setLabMode] = useState(initialLabMode); // 'guided' | 'audit'
  const [ivMode, setIvMode] = useState('height'); // 'height' | 'distance'
  const [rampHeightM, setRampHeightM] = useState(0.2);
  const [trackDistanceM, setTrackDistanceM] = useState(0.8);
  const [timingMode, setTimingMode] = useState('stopwatch'); // 'stopwatch' | 'light_gates'
  const [playbackRate, setPlaybackRate] = useState(1); // 1 | 0.5
  const [activeGraph, setActiveGraph] = useState('d-t'); // 'd-t' | 'v-t'

  // Optional Two-Stage "Spot the Error" AO3 Audit state (UX-01)
  const [auditSetupFixed, setAuditSetupFixed] = useState({ ruler: false, eye: false });
  const [auditStage2RunCompleted, setAuditStage2RunCompleted] = useState(false);
  const [auditAnomalyCircled, setAuditAnomalyCircled] = useState(false);

  const [rows, setRows] = useState(() => createInitialRows('height'));
  const [confirmClear, setConfirmClear] = useState(false);

  // Bidirectional Graph <-> Table highlighted row
  const [highlightedIvValue, setHighlightedIvValue] = useState(0.2);
  const [graphFeedback, setGraphFeedback] = useState(null);

  // Collapsible right split-pane dock (closed by default for 100% lab width)
  const [isDockOpen, setIsDockOpen] = useState(false);
  const [dockTab, setDockTab] = useState('tutor'); // 'tutor' | 'vmr'
  const [tutorPrompt, setTutorPrompt] = useState(null);
  const [externalTutorPrompt, setExternalTutorPrompt] = useState(null);
  const [activeTutorTrigger, setActiveTutorTrigger] = useState(null);

  // Ramp Focus View (lg:col-span-8 ~68% left ramp / lg:col-span-4 ~32% right live graph + compact scrollable table)
  const [isRampFocus, setIsRampFocus] = useState(false);

  // Grouped ZPD "? Ask About..." native popover with baseline fallback
  const rawPopoverId = useId();
  const tutorPopoverId = `ramp-ask-tutor-${rawPopoverId.replace(/:/g, '')}`;
  const tutorTriggerRef = useRef(null);
  const tutorPopoverRef = useRef(null);
  const {
    isNative: isNativeTutorPopover,
    fallbackOpen: tutorPopoverFallbackOpen,
    toggleFallback: toggleTutorPopoverFallback,
    closeFallback: closeTutorPopover,
  } = usePopoverFallback(tutorTriggerRef, tutorPopoverRef);

  const [isRunning, setIsRunning] = useState(false);
  const [currentMotion, setCurrentMotion] = useState(() => createZeroMotion(1.33));
  const [statusNote, setStatusNote] = useState(
    'Pick a preset and tap Release Car to record three repeat timings.'
  );

  // Imperative refs so mid-run React re-renders never cancel or reset animation
  const motionRef = useRef(currentMotion);
  const rafRef = useRef(0);
  const startTimeRef = useRef(null);
  const seedCounterRef = useRef(1);
  const rowsRef = useRef(rows);
  const externalPromptSeqRef = useRef(0);
  const tableScrollRef = useRef(null);
  const tableRowRefs = useRef(new Map());

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const scrollRowIntoTableView = useCallback((ivVal) => {
    const key = Number(ivVal).toFixed(2);
    const rowEl = tableRowRefs.current.get(key);
    const container = tableScrollRef.current;
    if (!rowEl || !container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior = prefersReduced ? 'auto' : 'smooth';

    // Only scroll the internal table container when it actually overflows vertically
    // or on lg+ viewport-locked mode, preventing outer page scroll jumps on mobile.
    const isViewportLocked =
      typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches;
    if (isViewportLocked) {
      rowEl.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior });
      return;
    }

    const headHeight = container.querySelector('thead')?.offsetHeight || 32;
    const rowTop = rowEl.offsetTop;
    const rowBottom = rowTop + rowEl.offsetHeight;
    const visibleTop = container.scrollTop + headHeight;
    const visibleBottom = container.scrollTop + container.clientHeight;
    if (rowTop < visibleTop) {
      container.scrollTo({ top: Math.max(0, rowTop - headHeight), behavior });
    } else if (rowBottom > visibleBottom) {
      container.scrollTo({ top: Math.max(0, rowBottom - container.clientHeight), behavior });
    }
  }, []);

  // Keyboard Escape exit for Ramp Focus View (when not typing in a form control or closing a popover)
  useEffect(() => {
    if (!isRampFocus) return undefined;
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      const active = document.activeElement;
      const tag = active?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.isContentEditable) {
        return;
      }
      const popoverEl = tutorPopoverRef.current;
      const isPopoverOpen =
        tutorPopoverFallbackOpen ||
        Boolean(popoverEl && popoverEl.matches && popoverEl.matches(':popover-open'));
      if (isPopoverOpen) return;
      setIsRampFocus(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRampFocus, tutorPopoverFallbackOpen]);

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
    startTimeRef.current = null;
    setIsRunning(false);
  }, []);

  const resetRun = useCallback(() => {
    stopAnimation();
    const zeroMotion = createZeroMotion(idealRun.totalTimeS);
    motionRef.current = zeroMotion;
    setCurrentMotion(zeroMotion);
  }, [stopAnimation, idealRun.totalTimeS]);

  const handleOpenDock = useCallback((tab) => {
    setIsDockOpen((prev) => {
      if (prev && dockTab === tab) return false;
      return true;
    });
    setDockTab(tab);
  }, [dockTab]);

  const handleSwitchVariant = useCallback(
    (next) => {
      const safe = next === 'c' ? 'c' : next === 'b' ? 'b' : 'a';
      setVariant(safe);
      if (!embeddedInStudio) {
        setSearchParams(
          (prev) => {
            const nextParams = new URLSearchParams(prev);
            nextParams.set('variant', safe);
            nextParams.set('step', String(activeStep));
            if (labMode === 'audit') nextParams.set('mode', 'audit');
            else nextParams.delete('mode');
            return nextParams;
          },
          { replace: true }
        );
      }
    },
    [activeStep, embeddedInStudio, labMode, setSearchParams]
  );

  const handleSwitchIvMode = useCallback(
    (nextMode) => {
      if (nextMode === ivMode) return;
      stopAnimation();
      const freshRows = createInitialRows(nextMode);
      rowsRef.current = freshRows;
      setIvMode(nextMode);
      setRows(freshRows);
      setConfirmClear(false);
      setGraphFeedback(null);
      setRampHeightM(0.2);
      setTrackDistanceM(0.8);
      const nextDefaultIv = nextMode === 'distance' ? 0.8 : 0.2;
      setHighlightedIvValue(nextDefaultIv);
      const nextIdeal = computeIdealRun(0.8, computeAcceleration(0.2, RAMP_LENGTH_M));
      const zero = createZeroMotion(nextIdeal.totalTimeS);
      motionRef.current = zero;
      setCurrentMotion(zero);
      setStatusNote(
        nextMode === 'height'
          ? 'IV set to Ramp height h (5 presets). Distance s locked at 0.80 m.'
          : 'IV set to Track distance s (5 presets). Ramp height h locked at 0.20 m.'
      );
      requestAnimationFrame(() => scrollRowIntoTableView(nextDefaultIv));
    },
    [ivMode, stopAnimation, scrollRowIntoTableView]
  );

  const handleSelectIvValue = useCallback(
    (val) => {
      stopAnimation();
      const nextH = ivMode === 'distance' ? rampHeightM : val;
      const nextS = ivMode === 'distance' ? val : trackDistanceM;
      if (ivMode === 'distance') {
        setTrackDistanceM(val);
      } else {
        setRampHeightM(val);
      }
      setHighlightedIvValue(val);
      scrollRowIntoTableView(val);
      const nextIdeal = computeIdealRun(nextS, computeAcceleration(nextH, RAMP_LENGTH_M));
      const zero = createZeroMotion(nextIdeal.totalTimeS);
      motionRef.current = zero;
      setCurrentMotion(zero);
    },
    [ivMode, rampHeightM, trackDistanceM, stopAnimation, scrollRowIntoTableView]
  );

  const handleSwitchTimingMode = useCallback(
    (nextTiming) => {
      if (nextTiming === timingMode) return;
      stopAnimation();
      const freshRows = createInitialRows(ivMode);
      rowsRef.current = freshRows;
      setTimingMode(nextTiming);
      setRows(freshRows);
      setGraphFeedback(null);
      const zero = createZeroMotion(idealRun.totalTimeS);
      motionRef.current = zero;
      setCurrentMotion(zero);
      setStatusNote(
        nextTiming === 'light_gates'
          ? 'Light gates remove reaction-time error. Table reset for 3 d.p. timings.'
          : 'Handheld stopwatch active (2 d.p.). Table reset for manual timings.'
      );
    },
    [timingMode, ivMode, idealRun.totalTimeS, stopAnimation]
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

      // Compute exact trial slot synchronously from rowsRef so statusNote reports t1 / t2 / t3 accurately
      const currentRow = rowsRef.current.find((r) => Math.abs(r.ivValue - ivVal) < 1e-4);
      const existingCount = currentRow ? currentRow.trials.length : 0;
      const recordedSlot = existingCount >= 3 ? 3 : existingCount + 1;
      const slotSubscript = ['t₁', 't₂', 't₃'][recordedSlot - 1] || `t${recordedSlot}`;

      setRows((prev) => {
        const nextRows = prev.map((row) => {
          if (Math.abs(row.ivValue - ivVal) > 1e-4) return row;
          if (row.trials.length >= 3) {
            const trimmed = [...row.trials.slice(0, 2), result];
            const cleanedExcluded = row.excludedIndices.filter((i) => i !== 2);
            return { ...row, trials: trimmed, excludedIndices: cleanedExcluded };
          }
          return { ...row, trials: [...row.trials, result] };
        });
        rowsRef.current = nextRows;
        return nextRows;
      });

      setHighlightedIvValue(ivVal);
      scrollRowIntoTableView(ivVal);

      const dp = result.decimals;
      const ivTag =
        ivMode === 'distance' ? `s = ${ivVal.toFixed(2)} m` : `h = ${ivVal.toFixed(2)} m`;
      if (result.causeTag) {
        const msg = `Recorded outlier ${slotSubscript} = ${result.timeS.toFixed(dp)} s (${result.causeTag}) at ${ivTag}. Tap the off-line x on the graph to circle it.`;
        setStatusNote(msg);
        setGraphFeedback(
          `Off-line reading plotted (${slotSubscript} = ${result.timeS.toFixed(dp)} s) - Tap x on graph to circle and omit`
        );
      } else {
        setStatusNote(`Logged ${slotSubscript} = ${result.timeS.toFixed(dp)} s at ${ivTag}.`);
        setGraphFeedback(null);
      }
    },
    [ivMode, scrollRowIntoTableView]
  );

  // Two-Stage "Spot the Error" Audit helpers (Part C)
  const isAuditMode = activeStep === 4;

  const handleSelectStep = useCallback(
    (stepNum) => {
      stopAnimation();
      setActiveStep(stepNum);
      if (stepNum === 4) {
        setLabMode('audit');
        setIvMode('height');
        setRampHeightM(0.2);
        setTrackDistanceM(0.8);
        setTimingMode('stopwatch');
        setHighlightedIvValue(0.2);
        setAuditSetupFixed({ ruler: false, eye: false });
        setAuditStage2RunCompleted(false);
        setAuditAnomalyCircled(false);
        setGraphFeedback(null);
        const auditAcc = computeAcceleration(0.2, RAMP_LENGTH_M);
        const auditRunInfo = computeCoastThroughRun(0.8, auditAcc, RAMP_LENGTH_M, DEFAULT_CARD_LENGTH_M);
        const zero = createZeroMotion(auditRunInfo.totalTimeS, auditRunInfo.totalVisualTimeS);
        motionRef.current = zero;
        setCurrentMotion(zero);
        const targetRow = rowsRef.current.find((r) => Math.abs(r.ivValue - 0.2) < 1e-4);
        if (!targetRow || targetRow.trials.length < 2) {
          const baseT1 = simulateTrialTiming({
            idealTimeS: auditRunInfo.totalTimeS,
            timingMode: 'stopwatch',
            seed: 101,
          });
          const baseT2 = simulateTrialTiming({
            idealTimeS: auditRunInfo.totalTimeS,
            timingMode: 'stopwatch',
            seed: 102,
          });
          const baseRows = ivMode === 'height' ? rowsRef.current : createInitialRows('height');
          const nextRows = baseRows.map((row) =>
            Math.abs(row.ivValue - 0.2) < 1e-4 && row.trials.length < 2
              ? { ...row, trials: [baseT1, baseT2], excludedIndices: [] }
              : row
          );
          rowsRef.current = nextRows;
          setRows(nextRows);
        }
        setStatusNote(
          'Stage 1: Fix the tilted vertical ruler (+ 90 deg set square) and ruler parallax to unlock Release Car.'
        );
      } else if (stepNum === 2) {
        setLabMode('guided');
      }
      if (!embeddedInStudio) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('step', String(stepNum));
            if (stepNum === 4) next.set('mode', 'audit');
            else next.delete('mode');
            return next;
          },
          { replace: true }
        );
      }
    },
    [embeddedInStudio, ivMode, setSearchParams, stopAnimation]
  );
  const auditSetupValid = auditSetupFixed.ruler && auditSetupFixed.eye;
  const auditSetupFixedCount = (auditSetupFixed.ruler ? 1 : 0) + (auditSetupFixed.eye ? 1 : 0);

  const handleFixAuditSetup = useCallback((key) => {
    setAuditSetupFixed((prev) => {
      if (prev[key]) return prev;
      const next = { ...prev, [key]: true };
      const bothFixed = next.ruler && next.eye;
      setStatusNote(
        bothFixed
          ? 'Stage 1 complete: ruler vertical with 90 deg set square and eye-level sightline aligned. Press Release Car for Stage 2.'
          : key === 'ruler'
            ? 'Fixed vertical ruler + 90 deg set square! Next, align the eye-level sightline at the vertical ruler.'
            : 'Fixed eye-level ruler reading! Next, snap the vertical ruler and place the 90 deg set square flush on the bench.'
      );
      return next;
    });
  }, []);

  const handleResetAudit = useCallback(() => {
    stopAnimation();
    setTimingMode('stopwatch');
    setAuditSetupFixed({ ruler: false, eye: false });
    setAuditStage2RunCompleted(false);
    setAuditAnomalyCircled(false);
    setGraphFeedback(null);
    const runInfo = computeCoastThroughRun(
      trackDistanceM,
      acceleration,
      RAMP_LENGTH_M,
      DEFAULT_CARD_LENGTH_M
    );
    const zero = createZeroMotion(runInfo.totalTimeS, runInfo.totalVisualTimeS);
    motionRef.current = zero;
    setCurrentMotion(zero);
    setStatusNote(
      'Spot the Error reset. Stage 1: Fix the tilted metre ruler and parallax sightline to unlock Release Car.'
    );
  }, [stopAnimation, trackDistanceM, acceleration]);

  const auditSetupProp = useMemo(
    () =>
      isAuditMode
        ? {
            active: true,
            rulerFixed: auditSetupFixed.ruler,
            eyeFixed: auditSetupFixed.eye,
            onFixRuler: () => handleFixAuditSetup('ruler'),
            onFixEye: () => handleFixAuditSetup('eye'),
          }
        : null,
    [isAuditMode, auditSetupFixed.ruler, auditSetupFixed.eye, handleFixAuditSetup]
  );

  /**
   * Imperative requestAnimationFrame physics run loop with BUG-02 end-stop coast-through.
   * - Freezes stopwatch/data-logger readout, graph trace, and table logging cleanly at
   *   `elapsedS >= runInfo.totalTimeS` (s = trackDistanceM), identically at 1x and 0.5x.
   * - Continues physical car motion smoothly past FINISH / GATE 2 (flashing Gate 2
   *   #00D4AA -> #FF6B35 -> #00D4AA) until the nose reaches the end stop (`totalVisualTimeS`).
   */
  const handleReleaseCar = useCallback(() => {
    if (isAuditMode && !auditSetupValid) {
      setStatusNote(
        `Stage 1 gate active: fix ${2 - auditSetupFixedCount} remaining apparatus flaw${2 - auditSetupFixedCount === 1 ? '' : 's'} before releasing the car.`
      );
      return;
    }

    stopAnimation();
    const runDist = trackDistanceM;
    const runAcc = acceleration;
    const runInfo = computeCoastThroughRun(
      runDist,
      runAcc,
      RAMP_LENGTH_M,
      DEFAULT_CARD_LENGTH_M
    );
    const targetIv = activeIvValue;
    const runAuditStage2 = isAuditMode && auditSetupValid;
    const mode = runAuditStage2 ? 'stopwatch' : timingMode;
    if (runAuditStage2 && timingMode !== 'stopwatch') {
      setTimingMode('stopwatch');
    }
    const injectNow = runAuditStage2;
    const runRate = playbackRate;

    const zero = createZeroMotion(runInfo.totalTimeS, runInfo.totalVisualTimeS);
    motionRef.current = zero;
    setCurrentMotion(zero);
    setHighlightedIvValue(targetIv);
    setIsRunning(true);
    setStatusNote(
      runRate < 1
        ? `Running at ${runRate}x slow motion (real-time physics coordinates preserved)...`
        : runAuditStage2
          ? 'Stage 2 run released: timer locks at FINISH while car coasts to the end stop...'
          : 'Car released from rest at fiducial mark...'
    );

    startTimeRef.current = null;
    let hasLoggedTiming = false;

    const step = (frameTime) => {
      if (startTimeRef.current === null) {
        startTimeRef.current = frameTime;
      }
      const elapsedS = ((frameTime - startTimeRef.current) / 1000) * runRate;
      const sample = sampleCoastThroughMotion(runDist, runAcc, elapsedS, RAMP_LENGTH_M);

      motionRef.current = sample;
      setCurrentMotion(sample);

      // Freeze timer/graph and log table trial at exact crossing moment s = trackDistanceM
      if (!hasLoggedTiming && elapsedS >= runInfo.totalTimeS) {
        hasLoggedTiming = true;
        logTrialIntoActiveRow(targetIv, runInfo.totalTimeS, mode, injectNow);
        if (runAuditStage2) {
          setAuditStage2RunCompleted(true);
          setAuditAnomalyCircled(false);
        }
      }

      if (elapsedS >= runInfo.totalVisualTimeS) {
        rafRef.current = 0;
        startTimeRef.current = null;
        setIsRunning(false);
        if (runAuditStage2) {
          setStatusNote(
            'Stage 2: Car hit end stop and logged a late/early stopwatch outlier. Tap the orange off-curve x on the graph to circle and omit it.'
          );
        }
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [
    isAuditMode,
    auditSetupValid,
    auditSetupFixedCount,
    stopAnimation,
    trackDistanceM,
    acceleration,
    activeIvValue,
    timingMode,
    playbackRate,
    logTrialIntoActiveRow,
  ]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const handleToggleExcludeCell = useCallback(
    (ivValue, trialIdx, source = 'table') => {
      const targetRow = rows.find((r) => Math.abs(r.ivValue - ivValue) < 1e-4);
      if (!targetRow) return;
      const trial = targetRow.trials[trialIdx];
      if (!trial) return;

      const wasExcluded = targetRow.excludedIndices.includes(trialIdx);
      const nextExcluded = wasExcluded
        ? targetRow.excludedIndices.filter((i) => i !== trialIdx)
        : [...targetRow.excludedIndices, trialIdx];

      const rowDist = ivMode === 'distance' ? targetRow.ivValue : trackDistanceM;
      const nextStats = computeTrialRowStats(
        targetRow.trials,
        nextExcluded,
        rowDist,
        timingMode,
        DEFAULT_CARD_LENGTH_M
      );
      const dp = timingMode === 'light_gates' ? 3 : 2;
      const trialLabel = `t${trialIdx + 1}`;
      const meanText =
        nextStats.meanTimeS !== null ? `${nextStats.meanTimeS.toFixed(dp)} s` : 'none';

      setRows((prev) =>
        prev.map((row) =>
          Math.abs(row.ivValue - ivValue) < 1e-4
            ? { ...row, excludedIndices: nextExcluded }
            : row
        )
      );
      setHighlightedIvValue(ivValue);

      if (!wasExcluded) {
        const prefix = source === 'graph' ? 'Circled anomaly on graph' : 'Circled anomaly';
        const pill =
          isAuditMode && auditStage2RunCompleted
            ? `AO3 Audit Complete: circled ${trialLabel} = ${trial.timeS.toFixed(dp)} s and recalculated mean to ${meanText}.`
            : `${prefix} (${trialLabel} = ${trial.timeS.toFixed(dp)} s) - Mean updated to ${meanText} - Tap again to restore`;
        if (isAuditMode && auditStage2RunCompleted) {
          setAuditAnomalyCircled(true);
        }
        setGraphFeedback(pill);
        setStatusNote(pill);
      } else {
        const pill = `Restored ${trialLabel} = ${trial.timeS.toFixed(dp)} s - Mean updated to ${meanText}`;
        if (isAuditMode) {
          setAuditAnomalyCircled(false);
        }
        setGraphFeedback(pill);
        setStatusNote(pill);
      }
    },
    [rows, ivMode, trackDistanceM, timingMode, isAuditMode, auditStage2RunCompleted]
  );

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

  const plotModel = useMemo(
    () =>
      buildGraphPlotModel({
        rows,
        ivMode,
        activeIvValue,
        trackDistanceM,
        timingMode,
        cardLengthM: DEFAULT_CARD_LENGTH_M,
        idealRun,
        acceleration,
      }),
    [rows, ivMode, activeIvValue, trackDistanceM, timingMode, idealRun, acceleration]
  );

  const tutorTriggers = useMemo(
    () =>
      buildContextualTutorTriggers({
        ivMode,
        timingMode,
        activeGraph,
        rampHeightM,
        trackDistanceM,
        cardLengthM: DEFAULT_CARD_LENGTH_M,
        rows,
      }),
    [ivMode, timingMode, activeGraph, rampHeightM, trackDistanceM, rows]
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
        formulaRef: activeTutorTrigger?.formulaRef,
        auditState: {
          enabled: isAuditMode,
          rulerFixed: auditSetupFixed.ruler,
          eyeFixed: auditSetupFixed.eye,
          stage2RunCompleted: auditStage2RunCompleted,
          anomalyCircled: auditAnomalyCircled,
        },
      }),
    [
      ivMode,
      timingMode,
      activeGraph,
      rampHeightM,
      trackDistanceM,
      rows,
      activeTutorTrigger,
      isAuditMode,
      auditSetupFixed.ruler,
      auditSetupFixed.eye,
      auditStage2RunCompleted,
      auditAnomalyCircled,
    ]
  );

  const handleActivateTutorTrigger = useCallback(
    (trigger) => {
      if (!trigger) return;
      setActiveTutorTrigger(trigger);
      closeTutorPopover();
      if (embeddedInStudio) {
        if (onSyncTutor) {
          onSyncTutor(vmrContext.interactiveState, {
            label: trigger.label,
            subtitle: trigger.hint || 'Ramp Practical',
            suggestedPrompt: trigger.prompt,
          });
        }
        if (onOpenTutor) {
          onOpenTutor();
        } else if (!onSyncTutor) {
          onToggleTutor?.();
        }
        return;
      }
      setDockTab('tutor');
      setIsDockOpen(true);
      setTutorPrompt(null);
      externalPromptSeqRef.current += 1;
      setExternalTutorPrompt({
        id: externalPromptSeqRef.current,
        text: trigger.prompt,
      });
    },
    [closeTutorPopover, embeddedInStudio, onOpenTutor, onSyncTutor, onToggleTutor, vmrContext.interactiveState]
  );

  const handleOpenTutorDebrief = useCallback(() => {
    handleActivateTutorTrigger(tutorTriggers.primaryByArea.vmr);
  }, [handleActivateTutorTrigger, tutorTriggers.primaryByArea.vmr]);

  const decimals = timingMode === 'light_gates' ? 3 : 2;
  const hasAnyTrial = rows.some((r) => r.trials.length > 0);
  const hasUncircledAnomaly = plotModel.anomalyMarkers.some((pt) => !pt.isExcluded);
  const completedRatioRows = rowStatsList.filter((item) => item.stats.sOverT2 !== null);
  const isLightGates = timingMode === 'light_gates';

  const stepItems = [
    { id: 1, label: 'Watch & Predict' },
    { id: 2, label: 'Guided Lab' },
    { id: 3, label: 'Exam Grid' },
    { id: 4, label: 'Spot the Error' },
  ];

  const examGridDataPoints = useMemo(() => {
    const recorded = rowStatsList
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
      });
    if (recorded.length >= 2) return recorded;
    // Fallback ideal reference series when student enters Step 3 before recording trials
    return rows.map((r) => {
      const hM = ivMode === 'height' ? r.ivValue : rampHeightM;
      const distM = ivMode === 'distance' ? r.ivValue : trackDistanceM;
      const a = computeAcceleration(hM, RAMP_LENGTH_M);
      const idRun = computeIdealRun(distM, a, DEFAULT_CARD_LENGTH_M);
      if (ivMode === 'height') {
        return {
          key: `ref-${r.ivValue.toFixed(2)}`,
          ivValue: r.ivValue,
          x: hM,
          y: distM / idRun.totalTimeS,
          meanTimeS: idRun.totalTimeS,
          label: `h=${hM.toFixed(2)}m`,
        };
      }
      return {
        key: `ref-${r.ivValue.toFixed(2)}`,
        ivValue: r.ivValue,
        x: idRun.totalTimeS,
        y: distM,
        meanTimeS: idRun.totalTimeS,
        label: `s=${distM.toFixed(2)}m`,
      };
    });
  }, [rowStatsList, rows, ivMode, rampHeightM, trackDistanceM]);

  const practicalStepperBar = (
    <nav
      aria-label="Practical 4-step workflow"
      className="shrink-0 bg-[#080808] border-b border-[#1F1F1F] px-3 py-1 flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-1.5 overflow-x-auto">
        {embeddedInStudio && onReturnToChapter ? (
          <button
            type="button"
            onClick={onReturnToChapter}
            className="min-h-[36px] px-2 mr-1 rounded-md border border-[#1F1F1F] bg-[#0D0D0D] hover:border-[#00D4AA]/45 text-[11.5px] font-medium text-[#9CA3AF] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            title="Return to Chapter 1 lessons"
          >
            <ArrowLeft className="w-3 h-3 text-[#00D4AA]" aria-hidden="true" />
            <span>Ch. 1: {chapterTitle}</span>
          </button>
        ) : !embeddedInStudio ? (
          <button
            type="button"
            id="standalone-return-dashboard-btn"
            onClick={() => navigate('/dashboard')}
            className="min-h-[36px] px-2 mr-1 rounded-md border border-[#1F1F1F] bg-[#0D0D0D] hover:border-[#00D4AA]/45 text-[11.5px] font-medium text-[#9CA3AF] hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            title="Return to EDUVLE Studio Dashboard"
          >
            <ArrowLeft className="w-3 h-3 text-[#00D4AA]" aria-hidden="true" />
            <span>Studio</span>
          </button>
        ) : null}
        {stepItems.map((st, idx) => {
          const isCurrent = activeStep === st.id;
          const isDone =
            !isCurrent &&
            (completedSteps.has(st.id) ||
              (st.id === 2 && hasAnyTrial) ||
              (st.id === 4 && auditAnomalyCircled));
          return (
            <React.Fragment key={st.id}>
              {idx > 0 && (
                <span className="text-[#4B5563] font-studio-mono text-[11px]" aria-hidden="true">
                  -&gt;
                </span>
              )}
              <button
                type="button"
                id={`practical-step-${st.id}`}
                onClick={() => handleSelectStep(st.id)}
                aria-current={isCurrent ? 'step' : undefined}
                className={[
                  'min-h-[40px] px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors',
                  isCurrent
                    ? 'bg-[#141414] text-white border-[#00D4AA]/55'
                    : 'bg-transparent text-[#9CA3AF] border-transparent hover:text-white hover:bg-[#111111]',
                ].join(' ')}
              >
                <span
                  className={[
                    'w-5 h-5 rounded-full font-studio-mono text-[11px] font-semibold inline-flex items-center justify-center',
                    isCurrent
                      ? 'bg-[#00D4AA] text-[#050505]'
                      : isDone
                        ? 'bg-[#00D4AA]/20 text-[#00D4AA]'
                        : 'bg-[#1C1C1C] text-[#8A8F98]',
                  ].join(' ')}
                >
                  {isDone ? <Check className="w-3 h-3" aria-hidden="true" /> : st.id}
                </span>
                <span>{st.label}</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          id="open-method-sheet-btn"
          onClick={() => setMethodSheetOpen(true)}
          className="min-h-[40px] px-2.5 rounded-md bg-[#0D0D0D] border border-[#1F1F1F] hover:border-[#00D4AA]/50 text-xs font-medium text-[#E5E7EB] hover:text-white inline-flex items-center gap-1.5 transition-colors"
        >
          <FileText className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
          <span>Method Sheet</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (embeddedInStudio && onToggleTutor) {
              onToggleTutor();
            } else {
              handleOpenDock('tutor');
            }
          }}
          aria-expanded={embeddedInStudio ? propTutorOpen : isDockOpen && dockTab === 'tutor'}
          className={[
            'min-h-[40px] px-3 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors',
            (embeddedInStudio ? propTutorOpen : isDockOpen && dockTab === 'tutor')
              ? 'bg-[#00D4AA]/20 border-[#00D4AA]/55 text-[#00D4AA]'
              : 'bg-[#0D0D0D] border-[#00D4AA]/35 hover:bg-[#00D4AA]/12 text-[#00D4AA]',
          ].join(' ')}
        >
          <Bot className="w-3.5 h-3.5" aria-hidden="true" />
          <span>AI Tutor</span>
        </button>
      </div>
    </nav>
  );

  const labContent = (
    <div className="h-full min-h-0 bg-[#050505] text-[#F5F5F5] flex flex-col font-studio-sans overflow-hidden">
      {embeddedInStudio && practicalStepperBar}

      {/* STEP 1: WATCH & PREDICT */}
      {activeStep === 1 && (
        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
          <InteractiveBriefingVideo
            onCompleteStep={() => setCompletedSteps((prev) => new Set(prev).add(1))}
            onContinueToLab={() => handleSelectStep(2)}
          />
        </div>
      )}

      {/* STEP 3: DEDICATED FULL-HEIGHT EXAM GRID (68% Grid >= 480px tall / 32% Synced Table & Master Plotting Equation) */}
      {activeStep === 3 && (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 lg:p-4 scrollbar-thin">
          <div className="w-full max-w-[1440px] mx-auto space-y-2.5">
            {/* Quiet Collapsible 1-Min Plotting Example Video Bar */}
            <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setPlottingVideoOpen((prev) => !prev)}
                aria-expanded={plottingVideoOpen}
                className="w-full min-h-[44px] px-3 py-2 bg-[#0A0A0A] hover:bg-[#121212] flex items-center justify-between gap-2 text-xs font-medium text-[#E5E7EB] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Video className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                  <span>Watch 1-Min Plotting Example (Master Plotting Equation &amp; Scale Selection)</span>
                </span>
                {plottingVideoOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#8A8F98]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#8A8F98]" aria-hidden="true" />
                )}
              </button>
              {plottingVideoOpen && (
                <div className="p-3 border-t border-[#1F1F1F] bg-[#07090D]">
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
            </div>

            {/* 68% Exam Grid (>= 480px tall) / 32% Synced Table & Master Equation */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              <div
                id="step3-exam-grid-host"
                className="lg:col-span-8 min-h-[600px] bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-2.5 flex flex-col"
              >
                <ExamGridPlotter
                  xAxis={
                    ivMode === 'height'
                      ? { label: 'Ramp height h / m', symbol: 'h', unit: 'm', min: 0, maxData: 0.35 }
                      : { label: 'Time t / s', symbol: 't', unit: 's', min: 0, maxData: 2.0 }
                  }
                  yAxis={
                    ivMode === 'height'
                      ? { label: 'Average speed v / m/s', symbol: 'v', unit: 'm/s', min: 0, maxData: 1.2 }
                      : { label: 'Distance s / m', symbol: 's', unit: 'm', min: 0, maxData: 1.2 }
                  }
                  dataPoints={examGridDataPoints}
                  anomalyPoints={ivMode === 'height' ? [] : plotModel.anomalyMarkers}
                  bestFitPoints={examGridDataPoints}
                  highlightedKey={highlightedIvValue ? `row-${highlightedIvValue.toFixed(2)}` : null}
                  onToggleAnomaly={handleToggleExcludeCell}
                />
              </div>

              <aside className="lg:col-span-4 flex flex-col gap-3">
                <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-[#0A0A0A] border-b border-[#1F1F1F] flex items-center justify-between">
                    <h2 className="font-studio-display text-xs font-semibold text-white">
                      Synced Results ({hasAnyTrial ? 'Your Trials' : 'Reference Set'})
                    </h2>
                    <span className="font-studio-mono text-[10px] text-[#00D4AA]">{decimals} d.p.</span>
                  </div>
                  <div className="p-2 overflow-x-auto">
                    <table className="w-full text-left text-xs font-studio-mono">
                      <thead>
                        <tr className="text-[10.5px] text-white border-b border-[#00D4AA]">
                          <th className="py-1.5 px-2">{ivMode === 'height' ? 'h / m' : 's / m'}</th>
                          <th className="py-1.5 px-2">Mean t / s</th>
                          <th className="py-1.5 px-2">Avg v / m/s</th>
                        </tr>
                      </thead>
                      <tbody>
                        {examGridDataPoints.map((pt) => {
                          const meanT = Number(pt.meanTimeS ?? pt.x);
                          const avgV =
                            ivMode === 'height'
                              ? Number(pt.y)
                              : meanT > 1e-6
                                ? Number(pt.y) / meanT
                                : 0;
                          return (
                            <tr key={pt.key} className="border-b border-white/[0.05] text-[#D1D5DB]">
                              <td className="py-1.5 px-2">
                                {Number.isFinite(pt.ivValue) ? pt.ivValue.toFixed(2) : '-'}
                              </td>
                              <td className="py-1.5 px-2 text-[#00D4AA]">
                                {meanT.toFixed(decimals)}
                              </td>
                              <td className="py-1.5 px-2">{avgV.toFixed(2)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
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
          </div>
        </div>
      )}

      {/* STEP 2 (GUIDED LAB) & STEP 4 (SPOT THE ERROR): EXACT PRODUCTION COCKPIT */}
      {(activeStep === 2 || activeStep === 4) && (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Compact Sub-Toolbar (Variant Switcher, IV Toggle, Ask About..., VMR & Checks) */}
      <header className="sticky lg:static top-0 z-30 shrink-0 bg-[#050505]/95 border-b border-[#1F1F1F] backdrop-blur-md">
        <div className="w-full max-w-[1480px] mx-auto px-3 lg:px-4 py-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-studio-display text-xs font-semibold text-[#E5E7EB] whitespace-nowrap">
              {isAuditMode ? 'AO3 Apparatus & Anomaly Audit' : 'Ramp Bench Controls'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Variant Switcher */}
            <div
              role="tablist"
              aria-label="Bench visual variant"
              className="flex items-center bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-0.5 gap-0.5"
            >
              <button
                type="button"
                id="variant-tab-a"
                role="tab"
                aria-selected={variant === 'a'}
                onClick={() => handleSwitchVariant('a')}
                className={[
                  'ramp-lab-tab min-h-[44px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                  variant === 'a' ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
                ].join(' ')}
              >
                <Layers className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                <span>2D SVG</span>
              </button>
              <button
                type="button"
                id="variant-tab-b"
                role="tab"
                aria-selected={variant === 'b'}
                onClick={() => handleSwitchVariant('b')}
                className={[
                  'ramp-lab-tab min-h-[44px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                  variant === 'b' ? 'bg-[#141414] text-[#FFFFFF]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
                ].join(' ')}
              >
                <Box className="w-3.5 h-3.5 text-[#6C5CE7]" aria-hidden="true" />
                <span>3D Classic</span>
              </button>
              <button
                type="button"
                id="variant-tab-c"
                role="tab"
                aria-selected={variant === 'c'}
                onClick={() => handleSwitchVariant('c')}
                className={[
                  'ramp-lab-tab min-h-[44px] px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap',
                  variant === 'c' ? 'bg-[#141414] text-[#00D4AA]' : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
                ].join(' ')}
              >
                <Box className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                <span>3D CAD (Sculta)</span>
              </button>
            </div>

            {/* IV Mode Toggle (Step 2 Guided Lab only — strictly removed from Step 4 DOM) */}
            {!isAuditMode && (
              <div
                role="group"
                aria-label="Independent variable selector"
                className="flex items-center bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-0.5 gap-0.5"
              >
                <button
                  type="button"
                  aria-pressed={ivMode === 'height'}
                  onClick={() => handleSwitchIvMode('height')}
                  className={[
                    'min-h-[44px] px-2.5 rounded text-xs font-medium transition-colors',
                    ivMode === 'height'
                      ? 'bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/40'
                      : 'text-[#9CA3AF] hover:text-[#F5F5F5] border border-transparent',
                  ].join(' ')}
                >
                  Vary Height h
                </button>
                <button
                  type="button"
                  aria-pressed={ivMode === 'distance'}
                  onClick={() => handleSwitchIvMode('distance')}
                  className={[
                    'min-h-[44px] px-2.5 rounded text-xs font-medium transition-colors',
                    ivMode === 'distance'
                      ? 'bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/40'
                      : 'text-[#9CA3AF] hover:text-[#F5F5F5] border border-transparent',
                  ].join(' ')}
                >
                  Vary Distance s
                </button>
              </div>
            )}

            {/* Grouped, ZPD-Calibrated "? Ask About..." Popover Trigger */}
            <div className="inline-flex items-center">
              <button
                ref={tutorTriggerRef}
                type="button"
                popoverTarget={tutorPopoverId}
                onClick={isNativeTutorPopover ? undefined : toggleTutorPopoverFallback}
                aria-expanded={isNativeTutorPopover ? undefined : tutorPopoverFallbackOpen}
                className="min-h-[44px] px-2.5 rounded-md border border-[#1F1F1F] hover:border-[#00D4AA]/45 bg-[#0D0D0D] text-[#E5E7EB] hover:text-[#FFFFFF] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#00D4AA] shrink-0" aria-hidden="true" />
                <span>Ask About...</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" aria-hidden="true" />
              </button>

              <div
                ref={tutorPopoverRef}
                id={tutorPopoverId}
                popover="auto"
                className="ramp-tutor-popover scrollbar-thin"
              >
                <div className="sticky top-0 z-10 px-3 py-2 bg-[#0A0A0A] border-b border-[#1F1F1F] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-studio-display text-xs font-semibold text-[#FFFFFF]">
                      Ask About This Practical
                    </div>
                    <div className="font-studio-mono text-[10px] text-[#00D4AA] truncate">
                      {tutorTriggers.zpdBadgeLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeTutorPopover}
                    aria-label="Close Ask About menu"
                    className="min-h-[36px] min-w-[36px] rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-[#FFFFFF] hover:bg-[#141414]"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="p-2.5 space-y-3">
                  {tutorTriggers.groups.map((group) => (
                    <section key={group.id} className="space-y-1.5">
                      <h2 className="px-1 font-studio-mono text-[10px] uppercase tracking-wider font-semibold text-[#A1A9B7]">
                        {group.title}
                      </h2>
                      <div className="space-y-1">
                        {group.triggers.map((trigger) => {
                          const isActionBadge = trigger.badge === 'Off-Line x';
                          return (
                            <button
                              key={trigger.id}
                              type="button"
                              onClick={() => handleActivateTutorTrigger(trigger)}
                              className="w-full min-h-[44px] text-left px-2.5 py-2 rounded-md bg-[#050505] hover:bg-[#141414] border border-[#1F1F1F] hover:border-[#00D4AA]/45 transition-colors flex items-start justify-between gap-2"
                            >
                              <span className="min-w-0 space-y-0.5">
                                <span className="block text-xs font-medium text-[#F5F5F5] leading-snug">
                                  {trigger.label}
                                </span>
                                <span className="block text-[11px] text-[#9CA3AF] leading-snug">
                                  {trigger.hint}
                                </span>
                              </span>
                              <span
                                className={[
                                  'shrink-0 px-1.5 py-0.5 rounded font-studio-mono text-[9.5px] font-semibold border',
                                  isActionBadge
                                    ? 'bg-[#FF6B35]/15 border-[#FF6B35]/50 text-[#FF6B35]'
                                    : 'bg-[#00D4AA]/10 border-[#00D4AA]/30 text-[#00D4AA]',
                                ].join(' ')}
                              >
                                {trigger.badge}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              </div>
            </div>

            {/* VMR & Checks (Step 4 Spot the Error only — strictly removed from Step 2 DOM) */}
            {isAuditMode && (
              <button
                type="button"
                onClick={() => {
                  if (embeddedInStudio) {
                    handleOpenTutorDebrief();
                  } else {
                    handleOpenDock('vmr');
                  }
                }}
                aria-expanded={!embeddedInStudio ? isDockOpen && dockTab === 'vmr' : undefined}
                aria-controls={!embeddedInStudio ? 'ramp-lab-side-dock' : undefined}
                className={[
                  'min-h-[44px] px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors',
                  !embeddedInStudio && isDockOpen && dockTab === 'vmr'
                    ? 'bg-[#FF6B35]/15 border-[#FF6B35]/50 text-[#FF6B35]'
                    : 'bg-[#0D0D0D] border-[#1F1F1F] hover:border-[#00D4AA]/45 text-[#E5E7EB]',
                ].join(' ')}
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-[#FF6B35]" aria-hidden="true" />
                <span>VMR &amp; Checks</span>
              </button>
            )}


          </div>
        </div>
      </header>

      {/* Full-Width Viewport-Locked Split Cockpit: Main Lab Workspace */}
      <div className="flex-1 min-h-0 w-full max-w-[1480px] mx-auto px-3 lg:px-4 py-2 flex flex-col lg:flex-row gap-2.5 items-stretch lg:overflow-hidden">
        {/* Main Lab Workspace (uses div since StudioShell already provides the single page <main> landmark) */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-2 lg:overflow-hidden">
          {/* Compact Control Ribbon (<= 52px on lg+ in Guided Lab; adds concise Spot the Error bar when active) */}
          <section
            aria-label="Experiment controls and run actions"
            className="shrink-0 bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
          >
            {isAuditMode && (
              <div className="px-2.5 py-1 border-b border-[#1F1F1F] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={[
                      'px-2 py-0.5 rounded-full font-studio-mono text-[10.5px] font-bold border',
                      !auditSetupValid
                        ? 'bg-[#FF6B35]/16 border-[#FF6B35] text-[#FF6B35]'
                        : !auditStage2RunCompleted
                          ? 'bg-[#A79BFF]/16 border-[#A79BFF] text-[#C4B5FD]'
                          : !auditAnomalyCircled
                            ? 'bg-[#FF6B35]/16 border-[#FF6B35] text-[#FF6B35]'
                            : 'bg-[#00D4AA]/16 border-[#00D4AA] text-[#00D4AA]',
                    ].join(' ')}
                  >
                    {!auditSetupValid
                      ? `Stage 1: ${auditSetupFixedCount}/2 Apparatus Flaws Fixed`
                      : !auditStage2RunCompleted
                        ? 'Stage 1 Fixed · Press Release Car'
                        : !auditAnomalyCircled
                          ? 'Stage 2: Circle Off-Curve Anomaly on Graph'
                          : 'AO3 Audit Complete ✓'}
                  </span>

                  <button
                    type="button"
                    aria-pressed={auditSetupFixed.ruler}
                    onClick={() => handleFixAuditSetup('ruler')}
                    className={[
                      'min-h-[44px] px-2 rounded-md border font-studio-mono text-[10.5px] font-semibold transition-colors',
                      auditSetupFixed.ruler
                        ? 'bg-[#00D4AA]/12 border-[#00D4AA]/50 text-[#00D4AA]'
                        : 'bg-[#FF6B35]/12 border-[#FF6B35]/60 text-[#FF6B35] hover:bg-[#FF6B35]/20',
                    ].join(' ')}
                  >
                    {auditSetupFixed.ruler ? '1. Vertical Ruler + 90° Set Square ✓' : 'Fix 1: Tilted Vertical Ruler'}
                  </button>

                  <button
                    type="button"
                    aria-pressed={auditSetupFixed.eye}
                    onClick={() => handleFixAuditSetup('eye')}
                    className={[
                      'min-h-[44px] px-2 rounded-md border font-studio-mono text-[10.5px] font-semibold transition-colors',
                      auditSetupFixed.eye
                        ? 'bg-[#00D4AA]/12 border-[#00D4AA]/50 text-[#00D4AA]'
                        : 'bg-[#FF6B35]/12 border-[#FF6B35]/60 text-[#FF6B35] hover:bg-[#FF6B35]/20',
                    ].join(' ')}
                  >
                    {auditSetupFixed.eye ? '2. Eye-Level Ruler Reading ✓' : 'Fix 2: Eye-Level Ruler Reading'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleResetAudit}
                  className="min-h-[44px] px-2 rounded-md bg-[#141414] hover:bg-[#1C1C1C] border border-[#24262B] text-[11px] font-medium text-[#E5E7EB] inline-flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Audit</span>
                </button>
              </div>
            )}
            <div className="px-2.5 py-1 flex flex-wrap items-center justify-between gap-1.5">
              {/* Step 2 Guided Lab: 5 Inline IV Preset Pills + Timing Toggle (strictly removed from Step 4 DOM) */}
              {!isAuditMode ? (
                <>
                  <div className="flex items-center gap-1" role="group" aria-label="Preset IV values">
                    <span className="font-studio-mono text-[11px] font-semibold text-[#00D4AA] pr-1">
                      {ivMode === 'height' ? 'h:' : 's:'}
                    </span>
                    {ivPresets.map((val) => {
                      const selected = Math.abs(activeIvValue - val) < 1e-4;
                      return (
                        <button
                          key={val}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => handleSelectIvValue(val)}
                          className={[
                            'min-h-[44px] px-2 rounded-md border font-studio-mono tabular-nums text-[11.5px] font-semibold transition-colors',
                            selected
                              ? 'bg-[#00D4AA] text-[#050505] border-[#00D4AA]'
                              : 'bg-[#0A0A0A] text-[#E5E7EB] border-[#1F1F1F] hover:border-[#00D4AA]/45',
                          ].join(' ')}
                        >
                          {val.toFixed(2)}m
                        </button>
                      );
                    })}
                  </div>

                  <div
                    role="group"
                    aria-label="Timing mode"
                    className="flex items-center bg-[#0A0A0A] border border-[#1F1F1F] rounded-md p-0.5 gap-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={!isLightGates}
                      onClick={() => handleSwitchTimingMode('stopwatch')}
                      className={[
                        'min-h-[44px] px-2 rounded text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors',
                        !isLightGates
                          ? 'bg-[#141414] text-[#FFFFFF] border border-[#00D4AA]/45'
                          : 'text-[#9CA3AF] border border-transparent hover:text-[#F5F5F5]',
                      ].join(' ')}
                    >
                      <Timer className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                      <span>Stopwatch</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={isLightGates}
                      onClick={() => handleSwitchTimingMode('light_gates')}
                      className={[
                        'min-h-[44px] px-2 rounded text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors',
                        isLightGates
                          ? 'bg-[#141414] text-[#FFFFFF] border border-[#00D4AA]/45'
                          : 'text-[#9CA3AF] border border-transparent hover:text-[#F5F5F5]',
                      ].join(' ')}
                    >
                      <Radio className="w-3.5 h-3.5 text-[#FF6B35]" aria-hidden="true" />
                      <span>Light Gates</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="font-studio-mono text-[11px] text-[#9CA3AF]">
                  Locked exam setup: <span className="text-[#F5F5F5]">h = 0.20 m</span> ·{' '}
                  <span className="text-[#F5F5F5]">s = 0.80 m</span> ·{' '}
                  <span className="text-[#00D4AA]">Stopwatch</span>
                </div>
              )}

              {/* 1x | 0.5x Speed + Primary Release Car (+ Reset on Step 2 only) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Playback speed"
                  className="flex items-center bg-[#0A0A0A] border border-[#1F1F1F] rounded-md p-0.5 gap-0.5"
                >
                  {[1, 0.5].map((rate) => {
                    const active = playbackRate === rate;
                    return (
                      <button
                        key={rate}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPlaybackRate(rate)}
                        className={[
                          'min-h-[44px] px-2 rounded font-studio-mono text-[11px] font-semibold transition-colors',
                          active
                            ? 'bg-[#141414] text-[#00D4AA]'
                            : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
                        ].join(' ')}
                      >
                        {rate}x
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleReleaseCar}
                  disabled={isRunning || (isAuditMode && !auditSetupValid)}
                  className="min-h-[44px] px-3.5 rounded-md bg-[#00D4AA] hover:bg-[#00E5B8] disabled:opacity-45 disabled:cursor-not-allowed text-[#050505] font-studio-display text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>
                    {isRunning
                      ? 'Running...'
                      : isAuditMode && !auditSetupValid
                        ? `Fix ${2 - auditSetupFixedCount} Flaw${2 - auditSetupFixedCount === 1 ? '' : 's'} First`
                        : 'Release Car'}
                  </span>
                </button>

                {!isAuditMode && (
                  <button
                    type="button"
                    onClick={resetRun}
                    className="min-h-[44px] px-2.5 rounded-md bg-[#141414] hover:bg-[#1C1C1C] border border-[#24262B] text-xs font-medium text-[#E5E7EB] inline-flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* 2px Run Progress Line */}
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
          </section>

          {/* Unified Viewport-Locked Stage Grid: Standard (7/5 + full-width table) <-> Ramp Focus View (lg:col-span-8 ~68% left / lg:col-span-4 ~32% right) */}
          <div
            className={[
              'flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 items-stretch lg:overflow-hidden',
              isRampFocus
                ? 'lg:grid-rows-2'
                : 'lg:grid-rows-[minmax(240px,58fr)_minmax(155px,42fr)]',
            ].join(' ')}
          >
            {/* Panel 1: Ramp Stage (2D SVG or 3D Three.js) + Slim Non-Overlapping Footer Row Below Canvas */}
            <div
              className={[
                'flex flex-col gap-1.5 h-[320px] sm:h-[360px] lg:h-full lg:min-h-[300px] min-h-0',
                isRampFocus
                  ? 'lg:col-span-8 lg:col-start-1 lg:row-start-1 lg:row-span-2'
                  : 'lg:col-span-7 lg:col-start-1 lg:row-start-1',
              ].join(' ')}
              role="tabpanel"
              aria-labelledby={variant === 'a' ? 'variant-tab-a' : variant === 'c' ? 'variant-tab-c' : 'variant-tab-b'}
            >
              <div className="relative flex-1 min-h-0 w-full ramp-stage-panel">
                {variant === 'a' ? (
                  <RampBench2D
                    rampHeightM={rampHeightM}
                    rampLengthM={RAMP_LENGTH_M}
                    trackDistanceM={trackDistanceM}
                    timingMode={timingMode}
                    cardLengthM={DEFAULT_CARD_LENGTH_M}
                    currentMotion={currentMotion}
                    idealRun={idealRun}
                    setupAudit={auditSetupProp}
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
                      setupAudit={auditSetupProp}
                      modelVariant={variant === 'c' ? 'sculta' : 'classic'}
                    />
                  </Suspense>
                )}
              </div>

              {/* Slim Non-Overlapping Footer Row strictly below the ramp canvas (0 floating overlays on 3D canvas) */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 rounded-md bg-[#0A0A0A] border border-[#1F1F1F]">
                {!isAuditMode ? (
                  <aside
                    id="exp01-vote-footer"
                    aria-label="EXP-01 visual preference poll"
                    className="inline-flex flex-wrap items-center gap-1.5"
                  >
                    <span className="text-[10.5px] text-[#9CA3AF] whitespace-nowrap">EXP-01: Clearest view?</span>
                    {[
                      { id: 'svg2d', label: '2D' },
                      { id: 'classic3d', label: '3D Classic' },
                      { id: 'sculta', label: '3D CAD' },
                    ].map((v) => {
                      const voted = myExp01Vote === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleCastExp01Vote(v.id)}
                          className={[
                            'px-1.5 py-0.5 rounded border font-studio-mono text-[10px] transition-colors',
                            voted
                              ? 'bg-[#00D4AA]/15 border-[#00D4AA]/55 text-[#00D4AA]'
                              : 'bg-[#121212] border-[#1F1F1F] text-[#D1D5DB] hover:border-[#00D4AA]/40',
                          ].join(' ')}
                        >
                          {v.label} ({exp01Votes[v.id] ?? 0})
                        </button>
                      );
                    })}
                  </aside>
                ) : (
                  <span className="font-studio-mono text-[10.5px] text-[#9CA3AF]">
                    AO3 Audit Bench · Tap flaws on canvas or in Stage 1 bar above
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setIsRampFocus((prev) => !prev)}
                  aria-pressed={isRampFocus}
                  aria-label={
                    isRampFocus
                      ? 'Exit Focus View and restore standard cockpit layout'
                      : 'Expand Ramp into Focus View with live graph and compact table on the right'
                  }
                  className={[
                    'ramp-focus-toggle hidden lg:inline-flex items-center justify-center gap-1.5 whitespace-nowrap h-7 px-2.5 rounded-md border text-[11px] font-medium transition-colors',
                    isRampFocus
                      ? 'bg-[#00D4AA]/20 border-[#00D4AA]/60 text-[#00D4AA]'
                      : 'bg-[#0D0D0D] border-[#1F1F1F] hover:border-[#00D4AA]/55 text-[#C8CDD5] hover:text-white',
                  ].join(' ')}
                >
                  {isRampFocus ? (
                    <Minimize2 width={14} height={14} className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Maximize2 width={14} height={14} className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isRampFocus ? 'Exit Focus (Esc)' : 'Expand Ramp'}</span>
                </button>
              </div>
            </div>

            {/* Panel 2: Live Synchronized Graph */}
            <div
              className={[
                'min-h-[240px] lg:min-h-0 h-full overflow-hidden',
                isRampFocus
                  ? 'lg:col-span-4 lg:col-start-9 lg:row-start-1'
                  : 'lg:col-span-5 lg:col-start-8 lg:row-start-1',
              ].join(' ')}
            >
              <RampLabGraphs
                activeGraph={activeGraph}
                onSelectGraph={setActiveGraph}
                telemetry={telemetry}
                currentMotion={currentMotion}
                idealRun={idealRun}
                trackDistanceM={trackDistanceM}
                acceleration={acceleration}
                plotModel={plotModel}
                highlightedIvValue={highlightedIvValue}
                onHighlightRow={setHighlightedIvValue}
                onToggleExcludeTrial={handleToggleExcludeCell}
                graphFeedback={graphFeedback}
                ivMode={ivMode}
                compact={isRampFocus}
                onAskTutor={() => handleActivateTutorTrigger(tutorTriggers.primaryByArea.graph)}
                askTutorLabel={`Ask AI Tutor about this graph: ${tutorTriggers.primaryByArea.graph.label}`}
                hideExamGridTab={activeStep === 2 || activeStep === 4}
              />
            </div>

            {/* Panel 3: Edexcel Results Table with Internal Scroll Region & Sticky Headers */}
            <section
              className={[
                'min-h-[155px] h-full bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden flex flex-col',
                isRampFocus
                  ? 'lg:col-span-4 lg:col-start-9 lg:row-start-2'
                  : 'lg:col-span-12 lg:col-start-1 lg:row-start-2',
              ].join(' ')}
            >
              <div className="px-2.5 py-1 border-b border-[#1F1F1F] bg-[#0A0A0A] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <h2
                    id="edexcel-results-heading"
                    className="font-studio-display text-xs sm:text-[13px] font-semibold text-[#FFFFFF] shrink-0"
                  >
                    {isRampFocus ? 'Results Table' : 'Edexcel Results Table'}
                  </h2>
                  {!isRampFocus && (
                    <p
                      role="status"
                      aria-live="polite"
                      className="text-[11.5px] text-[#C8CDD5] truncate"
                    >
                      {statusNote}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-studio-mono text-[10.5px] text-[#00D4AA]">
                    {isRampFocus
                      ? `${decimals} d.p.`
                      : `Precision: ${decimals} d.p. (${isLightGates ? 'Light Gates' : 'Stopwatch'})`}
                  </span>
                  {!isAuditMode &&
                    (!confirmClear ? (
                      <button
                        type="button"
                        disabled={!hasAnyTrial}
                        onClick={() => setConfirmClear(true)}
                        className="min-h-[34px] px-2 rounded-md bg-[#141414] hover:bg-[#1C1C1C] disabled:opacity-40 border border-[#24262B] text-[11px] font-medium text-[#9CA3AF] hover:text-[#F5F5F5] inline-flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Clear</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const freshRows = createInitialRows(ivMode);
                          rowsRef.current = freshRows;
                          setRows(freshRows);
                          setConfirmClear(false);
                          setGraphFeedback(null);
                          resetRun();
                          setStatusNote('Table cleared. Ready for a fresh investigation.');
                        }}
                        className="min-h-[34px] px-2 rounded-md bg-[#EF4444]/20 border border-[#EF4444]/50 text-[11px] font-semibold text-[#FCA5A5]"
                      >
                        Confirm Clear
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => handleActivateTutorTrigger(tutorTriggers.primaryByArea.table)}
                    aria-label={`Ask AI Tutor about trials and mean: ${tutorTriggers.primaryByArea.table.label}`}
                    title={tutorTriggers.primaryByArea.table.label}
                    className={[
                      'min-h-[44px] min-w-[44px] rounded-md border inline-flex items-center justify-center transition-colors',
                      hasUncircledAnomaly
                        ? 'border-[#FF6B35]/55 bg-[#FF6B35]/15 hover:bg-[#FF6B35]/22 text-[#FF6B35]'
                        : 'border-[#1F1F1F] bg-[#0D0D0D] hover:border-[#00D4AA]/50 hover:text-[#00D4AA] text-[#9CA3AF]',
                    ].join(' ')}
                  >
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {isRampFocus && (
                <p
                  role="status"
                  aria-live="polite"
                  className="px-2.5 py-1 border-b border-[#1F1F1F] bg-[#080808] text-[10.5px] text-[#C8CDD5] truncate shrink-0"
                >
                  {statusNote}
                </p>
              )}

              <div
                ref={tableScrollRef}
                tabIndex={0}
                role="region"
                aria-labelledby="edexcel-results-heading"
                className="ramp-trials-table-wrap overflow-y-auto overflow-x-auto flex-1 min-h-0 max-h-[320px] lg:max-h-none scrollbar-thin"
              >
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-[#0D0D0D]">
                    <tr className="bg-[#0D0D0D] text-[#FFFFFF] font-studio-mono text-[10.5px]">
                      <th scope="col" className="py-1.5 px-2 border-b border-[#00D4AA] whitespace-nowrap">
                        {isRampFocus
                          ? ivMode === 'distance'
                            ? 's / m'
                            : 'h / m'
                          : ivMode === 'distance'
                            ? 'Distance / m'
                            : 'Ramp height / m'}
                      </th>
                      <th scope="col" className="py-1.5 px-1.5 border-b border-[#00D4AA] text-center whitespace-nowrap">
                        {isRampFocus ? 't₁' : 't₁ / s'}
                      </th>
                      <th scope="col" className="py-1.5 px-1.5 border-b border-[#00D4AA] text-center whitespace-nowrap">
                        {isRampFocus ? 't₂' : 't₂ / s'}
                      </th>
                      <th scope="col" className="py-1.5 px-1.5 border-b border-[#00D4AA] text-center whitespace-nowrap">
                        {isRampFocus ? 't₃' : 't₃ / s'}
                      </th>
                      <th scope="col" className="py-1.5 px-2 border-b border-[#00D4AA] whitespace-nowrap">
                        {isRampFocus ? 'Mean / s' : 'Mean time / s'}
                      </th>
                      <th scope="col" className="py-1.5 px-2 border-b border-[#00D4AA] whitespace-nowrap">
                        {isRampFocus ? 'v̄ / m/s' : 'Average speed / m/s'}
                      </th>
                      <th scope="col" className="py-1.5 px-2 border-b border-[#00D4AA] whitespace-nowrap">
                        {isRampFocus ? 'a / m/s²' : 'Acceleration / m/s²'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="font-studio-mono tabular-nums">
                    {rowStatsList.map(({ row, stats }, rowIdx) => {
                      const isHighlightedRow =
                        highlightedIvValue !== null &&
                        Math.abs(row.ivValue - highlightedIvValue) < 1e-4;
                      const rowBg = isHighlightedRow
                        ? 'bg-[#00D4AA]/15'
                        : rowIdx % 2 === 1
                          ? 'bg-[#0D0D0D]'
                          : 'bg-[#050505]';

                      return (
                        <tr
                          key={row.ivValue}
                          ref={(node) => {
                            const key = row.ivValue.toFixed(2);
                            if (node) {
                              tableRowRefs.current.set(key, node);
                            } else {
                              tableRowRefs.current.delete(key);
                            }
                          }}
                          onClick={() => {
                            setHighlightedIvValue(row.ivValue);
                            scrollRowIntoTableView(row.ivValue);
                          }}
                          className={[
                            rowBg,
                            'cursor-pointer transition-colors hover:bg-[#141414]',
                            isHighlightedRow ? 'ramp-row-highlighted' : '',
                          ].join(' ')}
                        >
                          <th
                            scope="row"
                            className={[
                              'py-0.5 px-2 font-semibold border-b border-[#1F1F1F]',
                              isHighlightedRow
                                ? 'bg-[#09241F] text-[#00D4AA] border-l-2 border-l-[#00D4AA]'
                                : rowIdx % 2 === 1
                                  ? 'bg-[#0D0D0D] text-[#FFFFFF] border-l-2 border-l-transparent'
                                  : 'bg-[#050505] text-[#FFFFFF] border-l-2 border-l-transparent',
                            ].join(' ')}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectIvValue(row.ivValue);
                              }}
                              className="min-h-[44px] px-1 rounded text-left hover:text-[#00D4AA] transition-colors"
                              aria-label={`Select ${ivMode === 'distance' ? 'distance' : 'ramp height'} ${row.ivValue.toFixed(2)} metres`}
                            >
                              {row.ivValue.toFixed(2)}
                            </button>
                          </th>

                          {[0, 1, 2].map((slotIdx) => {
                            const tr = row.trials[slotIdx];
                            if (!tr) {
                              return (
                                <td
                                  key={slotIdx}
                                  className="py-1 px-1.5 text-center text-[#6B7280] border-b border-[#1F1F1F]"
                                >
                                  -
                                </td>
                              );
                            }
                            const isExcluded = row.excludedIndices.includes(slotIdx);
                            const isSuggested =
                              stats.suggestedAnomalyIndices.includes(slotIdx) ||
                              Boolean(tr.causeTag);
                            return (
                              <td
                                key={slotIdx}
                                className="py-0.5 px-1 text-center border-b border-[#1F1F1F]"
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleExcludeCell(row.ivValue, slotIdx, 'table');
                                  }}
                                  aria-pressed={isExcluded}
                                  title={
                                    tr.causeTag
                                      ? `${tr.causeTag}. Tap to circle and omit anomaly.`
                                      : 'Tap to circle and omit as an anomaly'
                                  }
                                  className={[
                                    'min-h-[44px] px-1 inline-flex items-center justify-center rounded-md transition-colors',
                                    isRampFocus ? 'min-w-[48px]' : 'min-w-[60px]',
                                  ].join(' ')}
                                >
                                  <span
                                    className={[
                                      'inline-flex items-center justify-center transition-colors',
                                      isExcluded
                                        ? 'border-2 border-[#FF6B35] bg-[#FF6B35]/15 text-[#FF6B35] rounded-full px-2 py-0.5 line-through'
                                        : isSuggested
                                          ? 'border border-dashed border-[#FF6B35] bg-[#FF6B35]/12 text-[#FFFFFF] rounded-md px-1.5 py-0.5'
                                          : 'border border-[#1F1F1F] bg-[#0A0A0A] text-[#F5F5F5] hover:border-[#00D4AA]/55 rounded-md px-1.5 py-0.5',
                                    ].join(' ')}
                                  >
                                    {tr.timeS.toFixed(decimals)}
                                  </span>
                                </button>
                              </td>
                            );
                          })}

                          <td className="py-1 px-2 text-[#00D4AA] font-semibold border-b border-[#1F1F1F] whitespace-nowrap">
                            {stats.meanTimeS !== null ? stats.meanTimeS.toFixed(decimals) : '-'}
                          </td>
                          <td className="py-1 px-2 text-[#F5F5F5] border-b border-[#1F1F1F] whitespace-nowrap">
                            {stats.averageSpeedMs !== null ? stats.averageSpeedMs.toFixed(2) : '-'}
                          </td>
                          <td className="py-1 px-2 text-[#F5F5F5] border-b border-[#1F1F1F] whitespace-nowrap">
                            {stats.accelerationMs2 !== null ? stats.accelerationMs2.toFixed(2) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      </div>
      </div>
      )}

      {/* LAYER 5: ISOLATED METHOD SHEET OVERLAY */}
      <PracticalMethodSheet
        isOpen={methodSheetOpen}
        onClose={() => setMethodSheetOpen(false)}
        practicalResource={practicalResource}
        chapterTitle={chapterTitle}
        isTeacherMode={embeddedInStudio ? propTeacherMode : localTeacherMode}
        onSyncTutor={onSyncTutor}
      />
    </div>
  );

  if (embeddedInStudio) {
    return labContent;
  }

  const standaloneTutorDock = isDockOpen ? (
    <aside
      id="ramp-lab-side-dock"
      aria-label="AI Tutor and VMR checks dock"
      className="ramp-dock-pane ramp-dock-sheet fixed inset-x-0 bottom-0 z-40 h-[78dvh] lg:static lg:inset-auto lg:z-auto lg:h-full lg:min-h-0 lg:w-[350px] xl:w-[380px] lg:shrink-0 bg-[#0A0A0A] border-t lg:border-t-0 lg:border-l border-[#1F1F1F] rounded-t-lg lg:rounded-none flex flex-col overflow-hidden"
    >
      {/* Dock Header + Tabs */}
      <div className="px-2.5 py-1.5 border-b border-[#1F1F1F] bg-[#0D0D0D] flex items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label="Side dock view"
          className="flex items-center gap-1 flex-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={dockTab === 'tutor'}
            onClick={() => setDockTab('tutor')}
            className={[
              'ramp-lab-tab min-h-[44px] flex-1 px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors',
              dockTab === 'tutor'
                ? 'bg-[#141414] text-[#FFFFFF]'
                : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
            ].join(' ')}
          >
            <Bot className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
            <span>AI Tutor</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={dockTab === 'vmr'}
            onClick={() => setDockTab('vmr')}
            className={[
              'ramp-lab-tab min-h-[44px] flex-1 px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors',
              dockTab === 'vmr'
                ? 'bg-[#141414] text-[#FFFFFF]'
                : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
            ].join(' ')}
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-[#FF6B35]" aria-hidden="true" />
            <span>VMR &amp; Checks</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsDockOpen(false)}
          aria-label="Close side dock"
          className="min-h-[44px] min-w-[44px] rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-[#FFFFFF] hover:bg-[#141414] transition-colors shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Tab 1: Live AI Tutor */}
      {dockTab === 'tutor' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="px-3 py-1.5 border-b border-[#1F1F1F] bg-[#080808] flex items-center justify-between gap-2 font-studio-mono text-[10px] text-[#9CA3AF] shrink-0">
            <span className="truncate">
              {tutorTriggers.zpdBadgeLabel} · {vmrContext.recordedRows.length} row(s)
            </span>
            <button
              type="button"
              onClick={handleOpenTutorDebrief}
              className="text-[#00D4AA] hover:underline shrink-0"
            >
              VMR Debrief
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <InteractiveTutor
              chapterId={CHAPTER_1_ID}
              user={session?.user || null}
              isTeacherMode={false}
              focus={{
                focused_chunk:
                  activeTutorTrigger?.focusChunk || 'Spec 1.5 Ramp Practical VMR Debrief',
              }}
              interactiveState={vmrContext.interactiveState}
              suggestedPrompt={tutorPrompt}
              onClearSuggestedPrompt={() => setTutorPrompt(null)}
              externalPrompt={externalTutorPrompt}
              onExternalPromptConsumed={() => setExternalTutorPrompt(null)}
              emptyStateHeader={
                <div className="space-y-1.5">
                  <div className="font-studio-mono text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                    Quick Topics
                  </div>
                  <div
                    role="group"
                    aria-label="Quick AI Tutor topics for this practical"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {tutorTriggers.topicChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => handleActivateTutorTrigger(chip.trigger)}
                        className="px-2 py-1 rounded-md border border-[#1F1F1F] bg-[#0D0D0D] hover:border-[#00D4AA]/45 hover:text-[#00D4AA] text-[11px] font-medium text-[#C8CDD5] transition-colors"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              }
            />
          </div>
        </div>
      ) : (
        /* Tab 2: VMR & Checks (Control Variables Locked, Spec-Only Equations, 3 VMR AO3 cards) */
        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-3 space-y-3">
          {/* Control Variables Locked */}
          <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-3 space-y-2">
            <h2 className="font-studio-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#00D4AA] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Control Variables Locked</span>
            </h2>
            <ul className="space-y-1 text-xs text-[#C8CDD5]">
              {[
                ...CONTROL_VARIABLES_BASE,
                ivMode === 'height'
                  ? `Constant distance s = ${trackDistanceM.toFixed(2)} m`
                  : `Constant ramp height h = ${rampHeightM.toFixed(2)} m`,
              ].map((ctrl) => (
                <li key={ctrl} className="flex items-start gap-1.5">
                  <span className="text-[#00D4AA]" aria-hidden="true">
                    •
                  </span>
                  <span>{ctrl}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Specification Kinematics Check (strictly Spec 1.4, 1.6, 1.10) */}
          <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-studio-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#A79BFF]">
                Average Speed &amp; Uniform Acceleration
              </h2>
              <button
                type="button"
                onClick={() =>
                  handleActivateTutorTrigger(tutorTriggers.primaryByArea.uniformAccel)
                }
                className="text-[10.5px] font-studio-mono text-[#00D4AA] hover:underline shrink-0"
              >
                Ask Tutor
              </button>
            </div>
            <ScannableMarkdown variant="tutor">
              {`- Calculate average speed with $v = \\dfrac{s}{t}$ and acceleration with $a = \\dfrac{v - u}{t}$ or $v^2 = u^2 + 2as$.`}
            </ScannableMarkdown>
            {completedRatioRows.length === 0 ? (
              <p className="text-[11.5px] text-[#9CA3AF]">
                Record trials across two or more presets to compare average speeds.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {completedRatioRows.map(({ row, stats }) => (
                  <div
                    key={row.ivValue}
                    className="px-2.5 py-1 rounded bg-[#050505] border border-[#1F1F1F] font-studio-mono text-[11px] text-[#E5E7EB]"
                  >
                    {ivMode === 'distance'
                      ? `s=${row.ivValue.toFixed(2)}m`
                      : `h=${row.ivValue.toFixed(2)}m`}
                    :{' '}
                    <span className="text-[#00D4AA] font-semibold">
                      {stats.averageSpeedMs !== null ? `${stats.averageSpeedMs.toFixed(2)} m/s` : '-'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3 VMR AO3 Exam Debrief Cards */}
          <article className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-studio-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#00D4AA]">
                1. Vary
              </div>
              <button
                type="button"
                onClick={() =>
                  handleActivateTutorTrigger(tutorTriggers.primaryByArea.setup)
                }
                className="text-[10.5px] font-studio-mono text-[#00D4AA] hover:underline"
              >
                Ask Tutor
              </button>
            </div>
            <ScannableMarkdown variant="tutor">
              {`- **Independent variable:** Change either ramp height $h$ or distance $s$ across at least 5 values.\n- **Fair test:** Release the same toy car from rest ($u = 0\\text{ m/s}$) at the same fiducial mark.`}
            </ScannableMarkdown>
            <details className="studio-disclosure pt-1 border-t border-[#1F1F1F]">
              <summary className="min-h-[44px] text-xs font-medium text-[#C8CDD5]">
                Quick Check: Why hold the ruler vertical?
              </summary>
              <p className="pt-1 text-xs text-[#C8CDD5] leading-relaxed">
                Use a set square against the bench so the metre ruler stays perpendicular and measures true vertical height h.
              </p>
            </details>
          </article>

          <article className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-studio-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#00D4AA]">
                2. Measure
              </div>
              <button
                type="button"
                onClick={() =>
                  handleActivateTutorTrigger(tutorTriggers.primaryByArea.timing)
                }
                className="text-[10.5px] font-studio-mono text-[#00D4AA] hover:underline"
              >
                Ask Tutor
              </button>
            </div>
            <ScannableMarkdown variant="tutor">
              {`- **Average speed:** Measure $s$ with a metre ruler and $t$ with a stopwatch for $v = \\dfrac{s}{t}$.\n- **Acceleration:** Use $a = \\dfrac{v - u}{t}$ or light gates timing a $0.10\\text{ m}$ card strip.\n- **Alignment:** Read the ruler at eye level and align the front of the car to each mark.`}
            </ScannableMarkdown>
            <details className="studio-disclosure pt-1 border-t border-[#1F1F1F]">
              <summary className="min-h-[44px] text-xs font-medium text-[#C8CDD5]">
                Quick Check: Why switch to light gates?
              </summary>
              <p className="pt-1 text-xs text-[#C8CDD5] leading-relaxed">
                Light gates and a data logger time the card strip automatically and remove human reaction-time error.
              </p>
            </details>
          </article>

          <article className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-studio-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#FF6B35]">
                3. Repeat
              </div>
              <button
                type="button"
                onClick={() =>
                  handleActivateTutorTrigger(tutorTriggers.primaryByArea.table)
                }
                className="text-[10.5px] font-studio-mono text-[#FF6B35] hover:underline"
              >
                Ask Tutor
              </button>
            </div>
            <ScannableMarkdown variant="tutor">
              {`- **Reliability:** Repeat timings at least 3 times, circle and omit anomalies, then calculate the mean.\n- **Specific cause:** Name a clear error such as stopping the stopwatch late, never vague "human error".`}
            </ScannableMarkdown>
            <details className="studio-disclosure pt-1 border-t border-[#1F1F1F]">
              <summary className="min-h-[44px] text-xs font-medium text-[#C8CDD5]">
                Quick Check: How do you treat an outlier?
              </summary>
              <p className="pt-1 text-xs text-[#C8CDD5] leading-relaxed">
                Circle the anomalous reading on the graph or table, omit it from the sum, and divide by the remaining valid repeats.
              </p>
            </details>
          </article>

          <button
            type="button"
            onClick={handleOpenTutorDebrief}
            className="w-full min-h-[44px] px-3 rounded-md bg-[#00D4AA]/15 hover:bg-[#00D4AA]/25 border border-[#00D4AA]/45 text-[#00D4AA] font-studio-display text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Bot className="w-4 h-4" aria-hidden="true" />
            <span>Debrief with AI Tutor</span>
          </button>
        </div>
      )}
    </aside>
  ) : null;

  const handleStandaloneRailSelect = (sectionId) => {
    if (sectionId === 'practicals') return;
    if (sectionId === 'settings') {
      navigate('/dashboard', { state: { section: 'settings' } });
      return;
    }
    navigate(`/dashboard/unit/${CHAPTER_1_UNIT_ID}/chapter/${CHAPTER_1_ID}`, {
      state: { section: sectionId },
    });
  };

  return (
    <StudioShell
      onToggleTutor={() => (isDockOpen ? setIsDockOpen(false) : handleOpenDock('tutor'))}
      topBar={
        <StudioTopBar
          breadcrumbs={[
            { label: 'Unit 1' },
            { label: 'Ch. 1: Movement & Position' },
            { label: 'Investigating Motion on a Ramp', active: true },
          ]}
          specBadge="Spec 1.5"
          showSidebarToggle={false}
          isSideMenuOpen={false}
          progressSummary={{ completedBlocks: 4, totalBlocks: 5, specRange: '1.3-1.10', totalXp: 120 }}
          user={session?.user ?? null}
          isTeacherMode={localTeacherMode}
          onToggleTeacherMode={() => setLocalTeacherMode((prev) => !prev)}
          isTutorOpen={isDockOpen}
          onToggleTutor={() => (isDockOpen ? setIsDockOpen(false) : handleOpenDock('tutor'))}
        />
      }
      iconRail={
        <IconRail
          activeId="practicals"
          onSelect={handleStandaloneRailSelect}
          onBrandClick={() => navigate('/dashboard')}
        />
      }
      topStepper={practicalStepperBar}
      tutorDock={standaloneTutorDock}
    >
      {labContent}
    </StudioShell>
  );
}