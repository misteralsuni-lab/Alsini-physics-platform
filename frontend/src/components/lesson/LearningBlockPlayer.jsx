import React, { useState, useEffect, useRef, useId, useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  BookOpen,
  FileText,
  Presentation,
  Triangle,
  Info,
  X,
} from 'lucide-react';
import ScannableMarkdown from './ScannableMarkdown';
import FoundationDemos from './FoundationDemos';
import InteractiveKinematicsGraph from './InteractiveKinematicsGraph';
import FormulaTriangleScaffold from './FormulaTriangleScaffold';
import BlockSelfCheck from './BlockSelfCheck';
import CompactDtGraphCard from './CompactDtGraphCard';
import { buildSafeInteractiveState } from '../../lib/kinematicsMath';
import { cleanStudentHeading, formatStudentOrTeacherText } from '../../lib/studentModeText';
import { CALM_BLOCK1_FOUNDATION_MD, formatWorkedExampleStage, normalizeCalmProseMath } from '../../lib/calmStudyContent';
import { usePopoverFallback } from '../../lib/usePopoverFallback';

const VIEW_MODE_STORAGE_KEY = 'eduvle.studio.blockViewMode';

const STAGE_LABELS = [
  { id: 'stage-1', num: '1', label: 'Foundation' },
  { id: 'stage-2', num: '2', label: 'Interactive Graph' },
  { id: 'stage-3', num: '3', label: 'Guided Modelling' },
  { id: 'stage-4', num: '4', label: 'Self-Check' },
];

const BLOCK_ACTIVE_FORMULAS = {
  1: {
    code: 'EQ-CH1-01',
    name: 'Average speed',
    inlineLatex: '$v = \\dfrac{s}{t}$',
    displayLatex: '$$v = \\dfrac{s}{t}$$',
    units: 'v in m/s · s (distance) in m · t (time) in s',
    note: 'Gradient of a distance-time graph equals speed. Steeper line = faster speed; flat line = stationary.',
    triangleVariant: 'speed',
  },
  2: {
    code: 'EQ-CH1-02',
    name: 'Acceleration',
    inlineLatex: '$a = \\dfrac{v - u}{t}$',
    displayLatex: '$$a = \\dfrac{v - u}{t}$$',
    units: 'a in m/s² · u (initial) & v (final) in m/s · t in s',
    note: 'Positive acceleration means speeding up in the positive direction; negative means deceleration.',
    triangleVariant: 'acceleration',
  },
  3: {
    code: 'EQ-CH1-06',
    name: 'v-t Gradient & Area',
    inlineLatex: '$a = \\dfrac{v - u}{t},\\; s = \\text{area}$',
    displayLatex: '$$a = \\dfrac{v - u}{t} \\qquad s = \\text{area under } v\\text{-}t\\text{ graph}$$',
    units: 'Gradient gives acceleration (m/s²) · Shaded area gives distance (m)',
    note: 'Split the area under a velocity-time graph into rectangles (v × t) and triangles (½ × b × h).',
    triangleVariant: null,
  },
  4: {
    code: 'EQ-CH1-03',
    name: 'Uniform acceleration',
    inlineLatex: '$v^2 = u^2 + (2 \\times a \\times s)$',
    displayLatex: '$$v^2 = u^2 + (2 \\times a \\times s)$$',
    units: 'v & u in m/s · a in m/s² · s in m (time t not needed)',
    note: 'Valid only when acceleration is uniform (constant). List u, v, a, s before substituting.',
    triangleVariant: null,
  },
};

const BLOCK_GUIDED_EXAMPLES = {
  1: [
    {
      code: 'WE-1',
      stage: 'I Do · Worked Model',
      title: 'Calculating Average Speed',
      formulaRef: 'ch1.average_speed',
      prompt: 'A runner covers $100\\text{ m}$ in $12.5\\text{ s}$. Calculate the runner’s average speed.',
      steps: [
        'List known values: $s = 100\\text{ m}$, $t = 12.5\\text{ s}$.',
        'Write the equation: $v = \\dfrac{s}{t}$.',
        'Substitute with units: $v = \\dfrac{100\\text{ m}}{12.5\\text{ s}} = 8.0\\text{ m/s}$.',
      ],
    },
    {
      code: 'WE-2',
      stage: 'We Do · Guided Walkthrough',
      title: 'Reading Gradient from a Distance-Time Graph',
      formulaRef: 'ch1.dt_gradient',
      prompt: 'Between $7.0\\text{ s}$ and $10.0\\text{ s}$ on this graph, distance rises from $6.0\\text{ m}$ to $12.0\\text{ m}$. Find the speed.',
      steps: [
        'Find the distance moved: $s = 12.0 - 6.0 = 6.0\\text{ m}$.',
        'Find the time taken: $t = 10.0 - 7.0 = 3.0\\text{ s}$.',
        'Compute the gradient (speed): $v = \\dfrac{s}{t} = \\dfrac{6.0\\text{ m}}{3.0\\text{ s}} = 2.0\\text{ m/s}$.',
      ],
    },
  ],
  2: [
    {
      code: 'WE-3',
      stage: 'I Do · Worked Model',
      title: 'Calculating Acceleration from Velocity Change',
      formulaRef: 'ch1.acceleration',
      prompt: 'A ball accelerates down a ramp from $u = 1.0\\text{ m/s}$ to $v = 6.0\\text{ m/s}$ in $t = 2.5\\text{ s}$.',
      steps: [
        'List known values: $u = 1.0\\text{ m/s}$, $v = 6.0\\text{ m/s}$, $t = 2.5\\text{ s}$.',
        'State the formula: $a = \\dfrac{v - u}{t}$.',
        'Substitute: $a = \\dfrac{6.0 - 1.0}{2.5} = \\dfrac{5.0}{2.5} = 2.0\\text{ m/s}^2$.',
      ],
    },
    {
      code: 'WE-4',
      stage: 'We Do · Rearranging for Time',
      title: 'Finding Time Taken to Accelerate',
      formulaRef: 'ch1.acceleration',
      prompt: 'A trolley accelerates at $2.0\\text{ m/s}^2$ from rest ($u = 0$) to $8.0\\text{ m/s}$. How long does this take?',
      steps: [
        'Rearrange $a = \\dfrac{v - u}{t}$ (or tap $t$ on the formula triangle): $t = \\dfrac{v - u}{a}$.',
        'Substitute: $t = \\dfrac{8.0 - 0}{2.0} = 4.0\\text{ s}$.',
      ],
    },
  ],
  3: [
    {
      code: 'WE-5',
      stage: 'I Do · Worked Model',
      title: 'Gradient & Area on a Velocity-Time Graph',
      formulaRef: 'ch1.vt_area',
      prompt: 'A cyclist speeds up uniformly from $0$ to $8.0\\text{ m/s}$ in $4.0\\text{ s}$, then cruises at $8.0\\text{ m/s}$ for another $4.0\\text{ s}$. Find total distance.',
      steps: [
        'Split the area under the $v$-$t$ graph into a triangle ($0$–$4\\text{ s}$) and a rectangle ($4$–$8\\text{ s}$).',
        'Triangle area: $s_1 = \\dfrac{1}{2} \\times 4.0 \\times 8.0 = 16\\text{ m}$.',
        'Rectangle area: $s_2 = 4.0 \\times 8.0 = 32\\text{ m}$.',
        'Total distance: $s = 16 + 32 = 48\\text{ m}$.',
      ],
    },
    {
      code: 'WE-6',
      stage: 'We Do · Guided Walkthrough',
      title: 'Acceleration from v-t Gradient',
      formulaRef: 'ch1.vt_gradient',
      prompt: 'During the final braking phase ($8.0\\text{ s}$ to $10.0\\text{ s}$), velocity drops from $8.0\\text{ m/s}$ to $0\\text{ m/s}$.',
      steps: [
        'Calculate change in velocity: $v - u = 0 - 8.0 = -8.0\\text{ m/s}$.',
        'Divide by time taken ($t = 2.0\\text{ s}$): $a = \\dfrac{v - u}{t} = \\dfrac{-8.0}{2.0} = -4.0\\text{ m/s}^2$ (negative sign indicates deceleration).',
      ],
    },
  ],
  4: [
    {
      code: 'WE-7',
      stage: 'I Do · Worked Model',
      title: 'Applying the Uniform Acceleration Equation',
      formulaRef: 'ch1.uniform_acceleration',
      prompt: 'A cyclist accelerates uniformly from $4.0\\text{ m/s}$ to $12.0\\text{ m/s}$ over a distance of $80\\text{ m}$. Calculate her acceleration.',
      steps: [
        'List knowns before substituting: $u = 4.0\\text{ m/s}$, $v = 12.0\\text{ m/s}$, $s = 80\\text{ m}$, $a = \\text{?}$ (no $t$).',
        'State the equation: $v^2 = u^2 + (2 \\times a \\times s)$.',
        'Substitute: $12.0^2 = 4.0^2 + (2 \\times a \\times 80) \\Rightarrow 144 = 16 + 160a$.',
        'Rearrange and solve: $a = \\dfrac{144 - 16}{160} = \\dfrac{128}{160} = 0.80\\text{ m/s}^2$.',
      ],
    },
  ],
};

function readInitialViewMode() {
  if (typeof window === 'undefined') return 'slide';
  try {
    return window.localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'page' ? 'page' : 'slide';
  } catch {
    return 'slide';
  }
}

function isEditableOrInteractiveTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
  if (typeof target.closest === 'function' && target.closest('[role="slider"], [role="dialog"], [contenteditable="true"]')) return true;
  return false;
}

/**
 * Compact active-formula pill + native Popover API quick reference + Formula Triangle
 * toggle kept reachable on Worked Example and Self-Check slides.
 */
function ActiveFormulaBar({ formula, isTeacherMode, showTriangle, onToggleTriangle }) {
  const rawId = useId();
  const popoverId = `formula-ref-${rawId.replace(/:/g, '')}`;
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const { isNative, fallbackOpen, toggleFallback, closeFallback } = usePopoverFallback(
    triggerRef,
    popoverRef
  );

  if (!formula) return null;

  return (
    <div className="space-y-3">
      <div className="px-3.5 py-2.5 rounded-lg bg-[#0A0A0A] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="font-studio-mono text-[0.75rem] uppercase tracking-wider font-semibold text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-2 py-0.5 rounded shrink-0">
            Active Formula
          </span>
          <span className="text-[0.875rem] font-medium text-[#C8CDD5]">{formula.name}:</span>
          <span className="text-[0.9375rem] text-[#FFFFFF]">
            <ScannableMarkdown variant="lesson" inline>{formula.inlineLatex}</ScannableMarkdown>
          </span>
          {isTeacherMode && formula.code && (
            <span className="font-studio-mono text-[0.6875rem] text-[#FF6B35] bg-[#FF6B35]/10 border border-[#FF6B35]/30 px-1.5 py-0.5 rounded">
              [{formula.code}]
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Native Popover API quick-reference button (with baseline-aware fallback) */}
          <button
            ref={triggerRef}
            type="button"
            popoverTarget={popoverId}
            onClick={isNative ? undefined : toggleFallback}
            aria-expanded={isNative ? undefined : fallbackOpen}
            className="min-h-[1.75rem] px-2.5 py-1 rounded-md bg-[#141414] border border-white/[0.12] hover:border-[#00D4AA]/40 text-[0.75rem] font-medium text-[#D1D5DB] hover:text-[#F8FAFC] flex items-center gap-1.5 transition-colors duration-150"
          >
            <Info className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} aria-hidden="true" />
            <span>Units &amp; Tip</span>
          </button>

          {formula.triangleVariant && (
            <button
              type="button"
              onClick={onToggleTriangle}
              aria-expanded={showTriangle}
              className={[
                'min-h-[1.75rem] px-2.5 py-1 rounded-md border text-[0.75rem] font-medium flex items-center gap-1.5 transition-colors duration-150',
                showTriangle
                  ? 'bg-[#6C5CE7]/15 border-[#6C5CE7]/45 text-[#C4B5FD]'
                  : 'bg-[#141414] border-white/[0.12] text-[#D1D5DB] hover:text-[#F8FAFC] hover:border-[#6C5CE7]/40',
              ].join(' ')}
            >
              <Triangle className="w-3.5 h-3.5 text-[#A79BFF]" strokeWidth={1.5} aria-hidden="true" />
              <span>Formula Triangle</span>
            </button>
          )}
        </div>
      </div>

      {/* Native Popover API panel (top-layer, light-dismiss, Esc-close) */}
      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className="studio-popover w-[340px]"
      >
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-studio-display text-[0.875rem] font-medium text-[#F8FAFC] truncate">
                {formula.name}
              </span>
              {isTeacherMode && formula.code && (
                <span className="font-studio-mono text-[0.625rem] text-[#00D4AA] bg-[#00D4AA]/[0.08] px-1.5 py-0.5 rounded">
                  [{formula.code}]
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={closeFallback}
              aria-label="Close formula reference"
              className="w-6 h-6 rounded flex items-center justify-center text-[#9CA3AF] hover:text-[#F8FAFC] hover:bg-[#161616] transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="py-1 text-center text-[#FFFFFF]">
            <ScannableMarkdown variant="lesson">{formula.displayLatex}</ScannableMarkdown>
          </div>
          <p className="font-studio-mono text-[0.6875rem] text-[#00D4AA] bg-[#050505] border border-white/[0.08] rounded px-2.5 py-1.5">
            {formula.units}
          </p>
          <p className="text-[0.8125rem] text-[#C8CDD5] leading-relaxed">{formula.note}</p>
        </div>
      </div>

      {showTriangle && formula.triangleVariant && (
        <FormulaTriangleScaffold
          variant={formula.triangleVariant}
          defaultOpen
          isTeacherMode={isTeacherMode}
        />
      )}
    </div>
  );
}

export default function LearningBlockPlayer({
  blocks = [],
  activeBlock,
  progressByBlockId = {},
  isTeacherMode = false,
  calmVariant = false,
  onSelectBlock,
  onSaveProgress,
  onLaunchPractical,
  onSyncTutor,
}) {
  const [viewMode, setViewMode] = useState(readInitialViewMode); // 'slide' | 'page'
  const [slideState, setSlideState] = useState({ blockId: null, index: 0 });
  const [triangleState, setTriangleState] = useState({ key: null, open: false });

  const topAnchorRef = useRef(null);
  const stageRefs = useRef({});

  const blockIndex = activeBlock?.block_index || 1;
  const activeBlockId = activeBlock?.id || null;
  const slideIndex = slideState.blockId === activeBlockId ? slideState.index : 0;

  // Build ordered slides for Slide-Switcher Mode (one focused idea per slide)
  const slides = useMemo(() => {
    if (!activeBlockId) return [];
    if (blockIndex === 1) {
      return [
        { id: 'foundation', label: 'Foundation Words', stageTag: 'Stage 1 · Core Ideas' },
        { id: 'demo-1', label: 'Classroom Loop Demo', stageTag: 'Stage 1 · Visual Demo 1' },
        { id: 'demo-2', label: '1D Direction Demo', stageTag: 'Stage 1 · Visual Demo 2' },
        { id: 'graph', label: 'Touchable d-t Graph', stageTag: 'Stage 2 · Live Motion & Graphs' },
        { id: 'modelling', label: 'Guided Modelling', stageTag: 'Stage 3 · Worked Examples' },
        { id: 'self-check', label: isTeacherMode ? 'AfL Self-Check' : 'Self-Check', stageTag: 'Stage 4 · Check Understanding' },
      ];
    }
    return [
      { id: 'foundation', label: 'Core Ideas', stageTag: 'Stage 1 · Foundation' },
      { id: 'graph', label: 'Interactive Graph', stageTag: 'Stage 2 · Live Motion & Graphs' },
      { id: 'modelling', label: 'Guided Modelling', stageTag: 'Stage 3 · Worked Examples' },
      { id: 'self-check', label: isTeacherMode ? 'AfL Self-Check' : 'Self-Check', stageTag: 'Stage 4 · Check Understanding' },
    ];
  }, [activeBlockId, blockIndex, isTeacherMode]);

  const safeSlideIndex = Math.min(slideIndex, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeSlideIndex] || slides[0] || null;
  const triangleScopeKey = `${activeBlockId || 'none'}:${currentSlide?.id || 'page'}`;
  const showSlideTriangle = triangleState.key === triangleScopeKey ? triangleState.open : false;

  // Scroll back to top whenever switching learning blocks (slide state resets automatically by blockId)
  useEffect(() => {
    topAnchorRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' });
  }, [activeBlockId]);

  // Keyboard Left/Right navigation in Slide Mode (strictly guarded when typing or adjusting sliders)
  useEffect(() => {
    if (viewMode !== 'slide' || slides.length === 0) return undefined;

    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (isEditableOrInteractiveTarget(e.target)) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSlideState((prev) => {
          const cur = prev.blockId === activeBlockId ? prev.index : 0;
          return { blockId: activeBlockId, index: Math.min(slides.length - 1, cur + 1) };
        });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideState((prev) => {
          const cur = prev.blockId === activeBlockId ? prev.index : 0;
          return { blockId: activeBlockId, index: Math.max(0, cur - 1) };
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode, slides.length, activeBlockId]);

  const toggleViewMode = () => {
    setViewMode((prev) => {
      const next = prev === 'slide' ? 'page' : 'slide';
      try {
        window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, next);
      } catch {
        // Ignore storage failure
      }
      return next;
    });
  };

  const toggleSlideTriangle = () => {
    setTriangleState((prev) => ({
      key: triangleScopeKey,
      open: prev.key === triangleScopeKey ? !prev.open : true,
    }));
  };

  const goToSlide = (nextIdx) => {
    const clamped = Math.max(0, Math.min(slides.length - 1, nextIdx));
    setSlideState({ blockId: activeBlockId, index: clamped });
    topAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!activeBlock) {
    return (
      <div className="max-w-[780px] mx-auto px-6 py-12 text-center space-y-2">
        <p className="font-studio-display text-lg text-[#F5F5F5]">
          Interactive lessons for this chapter are being prepared.
        </p>
        <p className="text-[14px] text-[#9CA3AF]">
          Switch to the Worksheet or Quiz tab above, or open Chapter 1: Movement and Position to explore the full interactive lesson.
        </p>
      </div>
    );
  }

  const progressRow = progressByBlockId[activeBlock.id] || null;
  const isCompleted = Boolean(progressRow?.is_completed);
  const currentIdx = blocks.findIndex((b) => b.id === activeBlock.id);
  const prevBlock = currentIdx > 0 ? blocks[currentIdx - 1] : null;
  const nextBlock = currentIdx >= 0 && currentIdx < blocks.length - 1 ? blocks[currentIdx + 1] : null;

  const rawFoundationMd = formatStudentOrTeacherText(activeBlock.metadata?.foundation || '', isTeacherMode);
  const foundationMd =
    calmVariant && blockIndex === 1 && !isTeacherMode
      ? CALM_BLOCK1_FOUNDATION_MD
      : calmVariant
        ? normalizeCalmProseMath(rawFoundationMd)
        : rawFoundationMd;
  const formatProse = (text) => {
    const cleaned = formatStudentOrTeacherText(text, isTeacherMode);
    return calmVariant && !isTeacherMode ? normalizeCalmProseMath(cleaned) : cleaned;
  };
  const vocabList = Array.isArray(activeBlock.metadata?.vocabulary)
    ? activeBlock.metadata.vocabulary
    : [];
  const examinerAlerts = Array.isArray(activeBlock.examiner_alerts)
    ? activeBlock.examiner_alerts
    : [];
  const guidedModels = BLOCK_GUIDED_EXAMPLES[blockIndex] || BLOCK_GUIDED_EXAMPLES[1];
  const activeFormula = BLOCK_ACTIVE_FORMULAS[blockIndex] || BLOCK_ACTIVE_FORMULAS[1];
  const showTriangleVariant = activeFormula.triangleVariant;

  const scrollToStage = (stageId) => {
    stageRefs.current[stageId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const askTutorAboutModel = (example) => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      blockId: activeBlock.id,
      blockSlug: activeBlock.slug,
      specRefs: activeBlock.spec_refs || [],
      mode: 'lesson',
      formulaRef: example.formulaRef,
    });
    onSyncTutor(telemetry, {
      label: example.title,
      teacherLabel: `${example.title} · ${example.code || 'WE'} · Spec ${(activeBlock.spec_refs || []).join('–')}`,
      detail: 'Guided worked example step-by-step support.',
      formulaRef: example.formulaRef,
      specRef: (activeBlock.spec_refs || []).join('–'),
      suggestedPrompt: `Walk me through the steps for "${example.title}" without skipping how the units work.`,
    });
  };

  const askTutorAboutExaminerAlert = (alert) => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      blockId: activeBlock.id,
      blockSlug: activeBlock.slug,
      specRefs: alert.spec_refs || activeBlock.spec_refs || [],
      mode: 'lesson',
    });
    onSyncTutor(telemetry, {
      label: 'Examiner Tip',
      teacherLabel: `Examiner Alert · ${alert.alert_id || 'EXM'} · ${alert.source_citation || ''}`,
      detail: formatStudentOrTeacherText(alert.verbatim_text, isTeacherMode),
      specRef: (alert.spec_refs || []).join(', '),
      suggestedPrompt: 'How can I make sure I earn full method marks on exam questions like this?',
    });
  };

  // Reusable Stage Sections (shared cleanly between Slide Mode & Page Mode)
  const renderFoundationContent = () => (
    <section aria-label="Foundation concepts" className="space-y-4">
      <div className="flex items-center gap-2">
        <BookOpen className="w-4 h-4 text-[#00D4AA]" strokeWidth={1.5} aria-hidden="true" />
        <h3 className="font-studio-display text-[1.25rem] font-bold tracking-tight text-[#FFFFFF]">
          Core Ideas First
        </h3>
      </div>

      {foundationMd ? (
        <div className="p-5 sm:p-6 rounded-lg bg-[#0D0D0D] border border-[#24262B]">
          <ScannableMarkdown variant="lesson" headingOffset={1}>
            {foundationMd}
          </ScannableMarkdown>
        </div>
      ) : (
        <div className="p-5 sm:p-6 rounded-lg bg-[#0D0D0D] border border-[#24262B] divide-y divide-white/[0.08]">
          {Array.isArray(activeBlock.sections) && activeBlock.sections.length > 0 ? (
            activeBlock.sections.slice(0, 2).map((sec, idx) => (
              <div key={idx} className="space-y-2.5 pt-4 first:pt-0 pb-4 last:pb-0">
                {sec.heading && (
                  <h4 className="font-studio-display text-[1.125rem] font-bold tracking-tight text-[#FFFFFF]">
                    {isTeacherMode ? sec.heading : cleanStudentHeading(sec.heading)}
                  </h4>
                )}
                <ScannableMarkdown variant="lesson" headingOffset={1}>
                  {formatStudentOrTeacherText(sec.body, isTeacherMode)}
                </ScannableMarkdown>
              </div>
            ))
          ) : (
            <ScannableMarkdown variant="lesson" headingOffset={1}>
              {formatStudentOrTeacherText(activeBlock.content_markdown, isTeacherMode)}
            </ScannableMarkdown>
          )}
        </div>
      )}

      {/* Key Vocabulary behind native <details>/<summary> to reduce initial wall-of-text */}
      {vocabList.length > 0 && (
        <details className="studio-disclosure bg-[#0D0D0D] border border-[#24262B] rounded-lg overflow-hidden">
          <summary className="px-4 py-3 bg-[#0A0A0A] hover:bg-[#141414] text-[#FFFFFF] transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60">
            <span className="font-studio-display text-[0.875rem] font-semibold text-[#FFFFFF]">
              Key Vocabulary ({vocabList.length} terms)
            </span>
          </summary>
          <div className="p-4 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3">
            {vocabList.map((item, idx) => (
              <div
                key={`${item.term}-${idx}`}
                className="p-3.5 rounded-md bg-[#050505] border border-white/[0.09] space-y-1.5"
              >
                <div className="font-studio-display text-[0.9375rem] font-bold text-[#FFFFFF]">
                  <ScannableMarkdown variant="lesson" inline>{formatProse(item.term)}</ScannableMarkdown>
                </div>
                <div className="text-[0.875rem] text-[#C8CDD5] leading-relaxed">
                  <ScannableMarkdown variant="lesson" inline>{formatProse(item.definition)}</ScannableMarkdown>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );

  const renderModellingContent = (includeActiveFormulaBar) => (
    <section aria-label="Guided modelling worked examples" className="space-y-4">
      <div>
        {(!calmVariant || isTeacherMode) && (
          <p className="font-studio-mono text-[0.75rem] uppercase tracking-wider font-semibold text-[#00D4AA]">
            Stage 3 · Guided Modelling
          </p>
        )}
        <h3 className="font-studio-display text-[1.25rem] font-bold tracking-tight text-[#FFFFFF] mt-0.5">
          Step-by-Step Worked Examples
        </h3>
      </div>

      {includeActiveFormulaBar && (
        <ActiveFormulaBar
          formula={activeFormula}
          isTeacherMode={isTeacherMode}
          showTriangle={showSlideTriangle}
          onToggleTriangle={toggleSlideTriangle}
        />
      )}

      <div className="space-y-3.5">
        {guidedModels.map((ex, idx) => (
          <div key={`${ex.title}-${idx}`} className="bg-[#0D0D0D] border border-[#24262B] rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0A0A0A] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-studio-mono text-[0.75rem] uppercase tracking-wider font-semibold text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-1.5 py-0.5 rounded">
                  {formatWorkedExampleStage(ex.stage, { calmVariant, isTeacherMode })}
                </span>
                <h4 className="font-studio-display text-[1rem] font-bold text-[#FFFFFF]">{ex.title}</h4>
                {isTeacherMode && ex.code && (
                  <span className="font-studio-mono text-[0.6875rem] text-[#A1A9B7] bg-[#141414] border border-white/[0.08] px-1.5 py-0.5 rounded">
                    [{ex.code}]
                  </span>
                )}
              </div>
              {!calmVariant && (
                <button
                  type="button"
                  onClick={() => askTutorAboutModel(ex)}
                  className="min-h-[1.75rem] px-2.5 py-1 rounded-md bg-[#141414] border border-white/[0.1] hover:border-[#00D4AA]/40 text-[0.75rem] text-[#C8CDD5] hover:text-[#00D4AA] flex items-center gap-1 transition-colors"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>Ask Tutor</span>
                </button>
              )}
            </div>
            <div className="p-4 sm:p-5 space-y-3.5">
              {calmVariant && ex.code === 'WE-2' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  <CompactDtGraphCard />
                  <ScannableMarkdown variant="lesson" className="text-[#FFFFFF]">
                    {formatProse(ex.prompt)}
                  </ScannableMarkdown>
                </div>
              ) : (
                <ScannableMarkdown variant="lesson" className="text-[#FFFFFF]">
                  {formatProse(ex.prompt)}
                </ScannableMarkdown>
              )}
              <details
                open={idx === 0 || undefined}
                className="studio-disclosure rounded-md bg-[#050505] border border-white/[0.09] overflow-hidden"
              >
                <summary className="px-3.5 py-2.5 text-[0.75rem] uppercase tracking-wider font-semibold font-studio-mono text-[#00D4AA] hover:bg-[#0D0D0D] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60">
                  <span>{idx === 0 ? 'Worked Steps' : 'Reveal Guided Steps'}</span>
                </summary>
                <ol role="list" className="p-3.5 space-y-3 list-none border-t border-white/[0.06]">
                  {ex.steps.map((step, sIdx) => (
                    <li key={sIdx} className="flex items-start gap-3 px-3.5 py-2.5 rounded-md bg-[#0A0A0A] border border-white/[0.08]">
                      <span className="font-studio-mono tabular-nums text-[0.75rem] font-semibold text-[#00D4AA] bg-[#141414] border border-[#00D4AA]/30 min-w-[1.5rem] min-h-[1.5rem] rounded flex items-center justify-center shrink-0 mt-0.5">
                        {sIdx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <ScannableMarkdown variant="lesson">{formatProse(step)}</ScannableMarkdown>
                      </div>
                    </li>
                  ))}
                </ol>
              </details>
            </div>
          </div>
        ))}
      </div>

      {/* In Page Mode, keep Formula Triangle scaffold right here as native <details> */}
      {!includeActiveFormulaBar && showTriangleVariant && (
        <FormulaTriangleScaffold
          variant={showTriangleVariant}
          isTeacherMode={isTeacherMode}
        />
      )}

      {/* Verbatim Examiner Alerts collapsed cleanly behind native <details> */}
      {examinerAlerts.length > 0 && (
        <div className="space-y-2.5">
          {examinerAlerts.map((alert, aIdx) => (
            <details
              key={alert.alert_id || aIdx}
              className="studio-disclosure rounded-lg bg-[#FF6B35]/[0.05] border border-[#FF6B35]/25 border-l-2 border-l-[#FF6B35] overflow-hidden"
            >
              <summary className="px-4 py-2.5 bg-[#0A0A0A]/80 hover:bg-[#141414] text-[#FFFFFF] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60">
                <AlertTriangle className="w-4 h-4 text-[#FF6B35] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span className="font-studio-display text-[0.875rem] font-bold text-[#FFFFFF]">
                  Examiner Tip
                </span>
                {isTeacherMode && (
                  <span className="ml-auto font-studio-mono text-[0.6875rem] text-[#FF6B35] bg-[#FF6B35]/10 px-1.5 py-0.5 rounded">
                    [{alert.alert_id}] · {alert.source_citation}
                  </span>
                )}
              </summary>
              <div className="px-4 py-3.5 border-t border-[#FF6B35]/20 space-y-2.5">
                <blockquote className="text-[0.9375rem] text-[#C8CDD5] leading-relaxed italic">
                  “{formatStudentOrTeacherText(alert.verbatim_text, isTeacherMode)}”
                </blockquote>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => askTutorAboutExaminerAlert(alert)}
                    className="text-[0.75rem] font-studio-mono text-[#A1A9B7] hover:text-[#00D4AA] transition-colors"
                  >
                    Discuss with Tutor →
                  </button>
                </div>
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );

  const isLastSlide = safeSlideIndex >= slides.length - 1;

  return (
    <div ref={topAnchorRef} data-block-view={viewMode} data-slide-id={currentSlide?.id || ''} className="min-h-full flex flex-col">
      <div className="flex-1 max-w-[840px] w-full mx-auto px-4 sm:px-6 py-5 pb-12 space-y-5">
        {/* Compact Block Header with quiet top-right View as Page / View as Slides toggle */}
        <header className="pb-4 border-b border-white/[0.08] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-studio-mono text-[11px] uppercase tracking-[0.06em] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-2 py-0.5 rounded">
                Part {blockIndex} of {blocks.length || 4}
              </span>

              {/* Spec codes & internal IDs appear ONLY in Teacher/Dev Mode */}
              {isTeacherMode && Array.isArray(activeBlock.spec_refs) && activeBlock.spec_refs.length > 0 && (
                <span className="font-studio-mono tabular-nums text-[11px] text-[#FF6B35] bg-[#FF6B35]/10 border border-[#FF6B35]/30 px-2 py-0.5 rounded">
                  Spec {activeBlock.spec_refs.join(', ')}
                </span>
              )}
              {isTeacherMode && activeBlock.metadata?.citation_id && (
                <span className="font-studio-mono text-[11px] text-[#9CA3AF] bg-[#0D0D0D] border border-white/[0.08] px-2 py-0.5 rounded">
                  [{activeBlock.metadata.citation_id}]
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span
                className={[
                  'font-studio-mono tabular-nums text-[0.6875rem] px-2 py-0.5 rounded border flex items-center gap-1.5',
                  isCompleted
                    ? 'text-[#22C55E] bg-[#22C55E]/[0.08] border-[#22C55E]/25'
                    : 'text-[#8F97A5] bg-[#0D0D0D] border-white/[0.1]',
                ].join(' ')}
              >
                {isCompleted && <CheckCircle2 className="w-3 h-3" aria-hidden="true" />}
                <span>
                  {isCompleted
                    ? `Completed · +${progressRow?.xp_awarded || activeBlock.xp_value || 25} XP`
                    : `${activeBlock.xp_value || 25} XP`}
                </span>
              </span>

              <button
                type="button"
                onClick={toggleViewMode}
                aria-pressed={viewMode === 'page'}
                className="min-h-[1.75rem] px-2.5 py-1 rounded-md bg-[#0D0D0D] border border-white/[0.1] hover:border-white/[0.2] text-[0.75rem] font-medium text-[#A1A9B7] hover:text-[#F8FAFC] flex items-center gap-1.5 transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60"
              >
                {viewMode === 'slide' ? (
                  <>
                    <FileText className="w-3.5 h-3.5 text-[#8F97A5]" strokeWidth={1.5} aria-hidden="true" />
                    <span>View as Page</span>
                  </>
                ) : (
                  <>
                    <Presentation className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} aria-hidden="true" />
                    <span>View as Slides</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <h2 className="font-studio-display text-xl sm:text-2xl font-semibold tracking-tight text-[#F5F5F5]">
            {isTeacherMode ? activeBlock.title : cleanStudentHeading(activeBlock.title)}
          </h2>

          {/* Page Mode: 4-Stage Jump Strip */}
          {viewMode === 'page' && (
            <nav aria-label="Block stages" className="flex flex-wrap items-center gap-1.5 pt-1">
              {STAGE_LABELS.map((stage) => (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => scrollToStage(stage.id)}
                  className="h-7 px-2.5 rounded-md bg-[#0D0D0D] border border-white/[0.08] hover:border-[#00D4AA]/35 text-[12px] text-[#9CA3AF] hover:text-[#F5F5F5] flex items-center gap-1.5 transition-colors duration-150"
                >
                  <span className="font-studio-mono text-[10.5px] text-[#00D4AA]">{stage.num}</span>
                  <span>{stage.label}</span>
                </button>
              ))}
            </nav>
          )}
        </header>

        {/* ================================================================
            SLIDE-SWITCHER MODE (Default) — One focused idea per slide
           ================================================================ */}
        {viewMode === 'slide' && currentSlide ? (
          <div className="space-y-4">
            <div data-slide-stage-bar="true" className="flex items-center justify-between gap-2">
              <p className="font-studio-mono text-[0.6875rem] uppercase tracking-[0.08em] text-[#00D4AA]">
                {currentSlide.stageTag}
              </p>
              <span className="font-studio-mono tabular-nums text-[0.6875rem] text-[#8F97A5]">
                {currentSlide.label}
              </span>
            </div>

            {/* Quiet screen-reader slide announcement */}
            <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
              Slide {safeSlideIndex + 1} of {slides.length}: {currentSlide.label}
            </div>

            {currentSlide.id === 'foundation' && renderFoundationContent()}

            {currentSlide.id === 'demo-1' && (
              <FoundationDemos block={activeBlock} variant="classroom-loop" calmVariant={calmVariant} onSyncTutor={onSyncTutor} />
            )}

            {currentSlide.id === 'demo-2' && (
              <FoundationDemos block={activeBlock} variant="blindfold-direction" calmVariant={calmVariant} onSyncTutor={onSyncTutor} />
            )}

            {currentSlide.id === 'graph' && (
              <InteractiveKinematicsGraph key={activeBlock.id} block={activeBlock} isTeacherMode={isTeacherMode} calmVariant={calmVariant} onSyncTutor={onSyncTutor} />
            )}

            {currentSlide.id === 'modelling' && renderModellingContent(true)}

            {currentSlide.id === 'self-check' && (
              <div className="space-y-4">
                <ActiveFormulaBar
                  formula={activeFormula}
                  isTeacherMode={isTeacherMode}
                  showTriangle={showSlideTriangle}
                  onToggleTriangle={toggleSlideTriangle}
                />
                <BlockSelfCheck
                  block={activeBlock}
                  progressRow={progressRow}
                  isTeacherMode={isTeacherMode}
                  calmVariant={calmVariant}
                  onSaveProgress={onSaveProgress}
                  onSyncTutor={onSyncTutor}
                  onReviewGraph={() => {
                    const graphIdx = slides.findIndex((s) => s.id === 'graph');
                    if (graphIdx >= 0) goToSlide(graphIdx);
                  }}
                />
              </div>
            )}
          </div>
        ) : (
          /* VIEW AS PAGE MODE — Full vertical scroll, demos stacked full-width */
          <div className="space-y-7 pb-8">
            <div ref={(el) => { stageRefs.current['stage-1'] = el; }} className="space-y-5 scroll-mt-4">
              {renderFoundationContent()}
              {blockIndex === 1 && (
                <FoundationDemos block={activeBlock} variant="all" calmVariant={calmVariant} onSyncTutor={onSyncTutor} />
              )}
            </div>

            <div ref={(el) => { stageRefs.current['stage-2'] = el; }} className="space-y-2 scroll-mt-4">
              {(!calmVariant || isTeacherMode) && (
                <p className="font-studio-mono text-[10.5px] uppercase tracking-[0.08em] text-[#00D4AA]">
                  Stage 2 · Explore Live Motion &amp; Graphs
                </p>
              )}
              <InteractiveKinematicsGraph key={activeBlock.id} block={activeBlock} isTeacherMode={isTeacherMode} calmVariant={calmVariant} onSyncTutor={onSyncTutor} />
            </div>

            <div ref={(el) => { stageRefs.current['stage-3'] = el; }} className="scroll-mt-4">
              {renderModellingContent(false)}
            </div>

            <div ref={(el) => { stageRefs.current['stage-4'] = el; }} className="scroll-mt-4">
              <BlockSelfCheck
                block={activeBlock}
                progressRow={progressRow}
                isTeacherMode={isTeacherMode}
                calmVariant={calmVariant}
                onSaveProgress={onSaveProgress}
                onSyncTutor={onSyncTutor}
                onReviewGraph={() => scrollToStage('stage-2')}
              />
            </div>

            <footer className="pt-4 border-t border-white/[0.08] flex items-center justify-between gap-3">
              {prevBlock ? (
                <button
                  type="button"
                  onClick={() => onSelectBlock?.(prevBlock)}
                  className="h-9 px-3.5 rounded-md bg-[#0D0D0D] border border-white/[0.08] hover:border-white/[0.2] text-[12.5px] text-[#D1D5DB] hover:text-[#F5F5F5] flex items-center gap-2 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                  <span className="truncate max-w-[200px]">
                    {isTeacherMode ? prevBlock.title : cleanStudentHeading(prevBlock.title)}
                  </span>
                </button>
              ) : (
                <div />
              )}

              {nextBlock && (
                <button
                  type="button"
                  onClick={() => onSelectBlock?.(nextBlock)}
                  className="h-9 px-3.5 rounded-md bg-[#141414] border border-[#00D4AA]/35 hover:bg-[#00D4AA]/15 text-[12.5px] font-medium text-[#F5F5F5] flex items-center gap-2 transition-colors"
                >
                  <span className="truncate max-w-[220px]">
                    Next: {isTeacherMode ? nextBlock.title : cleanStudentHeading(nextBlock.title)}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                </button>
              )}
            </footer>
          </div>
        )}
      </div>

      {/* Block 2 (Spec 1.5-1.6) End-of-Block Practical Launch CTA (final slide or page mode only) */}
      {onLaunchPractical &&
        (viewMode === 'page' || (slides.length > 0 && safeSlideIndex === slides.length - 1)) &&
        (activeBlock?.block_index === 2 ||
          (Array.isArray(activeBlock?.spec_refs) && activeBlock.spec_refs.includes('1.5'))) && (
          <div className="w-full max-w-3xl mx-auto px-4 pb-3 shrink-0">
            <div className="p-3.5 rounded-lg bg-[#0D0D0D] border border-[#00D4AA]/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-studio-mono text-[10.5px] uppercase tracking-wider text-[#00D4AA]">
                  Hands-On Investigation
                </div>
                <div className="font-studio-display text-sm font-semibold text-white">
                  Ready to collect your own ramp motion timings?
                </div>
                <p className="text-xs text-[#9CA3AF]">
                  Launch the 4-step interactive practical (Watch &amp; Predict, Guided Lab, Exam Grid, Spot the Error).
                </p>
              </div>
              <button
                type="button"
                id="block2-launch-ramp-lab-cta"
                onClick={onLaunchPractical}
                className="min-h-[44px] px-4 rounded-md bg-[#00D4AA] hover:bg-[#00E5B8] text-[#050505] font-studio-display text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <span>Launch Interactive Ramp Lab</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

      {/* Bottom Slide-Switcher Bar (sticky inside center workspace scroll area) */}
      {viewMode === 'slide' && slides.length > 0 && (
      <footer className="sticky bottom-0 z-20 bg-[#0A0A0A]/95 backdrop-blur-sm border-t border-white/[0.08] px-4 sm:px-6 py-3">
          <div className="max-w-[840px] mx-auto flex items-center justify-between gap-3">
            {/* Left: Back button */}
              <button
                type="button"
                data-slide-back-btn="true"
                onClick={() => goToSlide(safeSlideIndex - 1)}
                disabled={safeSlideIndex === 0}
                className="min-h-[2.25rem] px-3.5 py-1.5 rounded-md bg-[#0D0D0D] border border-white/[0.12] hover:border-white/[0.24] disabled:opacity-35 disabled:pointer-events-none text-[0.78125rem] font-medium text-[#D1D5DB] hover:text-[#F8FAFC] flex items-center gap-1.5 transition-colors shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                <span>Back</span>
              </button>

              {/* Center: Clickable progress segments + Slide X of Y */}
              <div className="flex-1 min-w-0 flex flex-col items-center gap-1.5 max-w-[360px]">
                <nav
                  aria-label="Slide progress"
                  className="w-full flex items-center gap-1.5"
                >
                  {slides.map((slide, idx) => {
                    const isCurrent = idx === safeSlideIndex;
                    const isVisited = idx < safeSlideIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => goToSlide(idx)}
                        aria-label={`Slide ${idx + 1} of ${slides.length}: ${slide.label}`}
                        aria-current={isCurrent ? 'step' : undefined}
                        className="group flex-1 py-1.5 flex items-center focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60 rounded"
                      >
                        <span
                          className={[
                            'block w-full h-[3px] rounded-full transition-colors duration-150',
                            isCurrent
                              ? 'bg-[#00D4AA]'
                              : isVisited
                                ? 'bg-[#00D4AA]/45 group-hover:bg-[#00D4AA]/75'
                                : 'bg-white/[0.14] group-hover:bg-white/[0.32]',
                          ].join(' ')}
                        />
                      </button>
                    );
                  })}
                </nav>
                <div className="flex items-center gap-2 font-studio-mono tabular-nums text-[0.6875rem] text-[#A1A9B7]">
                  <span>
                    Slide <strong className="font-medium text-[#F8FAFC]">{safeSlideIndex + 1}</strong> of {slides.length}
                  </span>
                  <span className="hidden sm:inline text-white/15" aria-hidden="true">·</span>
                  <span className="hidden sm:inline text-[#8F97A5]">← / → keys</span>
                </div>
              </div>

              {/* Right: Continue -> (or Next Part on last slide) */}
              {!isLastSlide ? (
                <button
                  type="button"
                  onClick={() => goToSlide(safeSlideIndex + 1)}
                  className="min-h-[2.25rem] px-4 py-1.5 rounded-md bg-[#00D4AA] hover:bg-[#00B894] text-[#050505] text-[0.78125rem] font-semibold flex items-center gap-1.5 transition-colors shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/70"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : nextBlock ? (
                <button
                  type="button"
                  onClick={() => onSelectBlock?.(nextBlock)}
                  className="min-h-[2.25rem] px-4 py-1.5 rounded-md bg-[#00D4AA] hover:bg-[#00B894] text-[#050505] text-[0.78125rem] font-semibold flex items-center gap-1.5 transition-colors shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/70"
                >
                  <span className="truncate max-w-[140px] sm:max-w-[200px]">
                    Next Part
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="min-h-[2.25rem] px-3.5 py-1.5 rounded-md bg-[#141414] border border-white/[0.1] text-[0.78125rem] font-medium text-[#8F97A5] flex items-center gap-1.5 shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />
                  <span>End of Part</span>
                </button>
              )}
          </div>
        </footer>
      )}
    </div>
  );
}
