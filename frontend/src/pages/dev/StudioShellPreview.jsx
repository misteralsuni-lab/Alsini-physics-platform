import React, { useState, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  FileSpreadsheet,
  FlaskConical,
  CheckSquare,
  AlertTriangle,
  Crosshair,
  CheckCircle2,
  ArrowRight,
  Sliders,
} from 'lucide-react';
import {
  StudioShell,
  IconRail,
  InnerSideMenu,
  StudioTopBar,
  ResizableTutorDock,
  CommandPalette,
} from '../../components/studio';

const VALID_VARIANTS = new Set(['a', 'b', 'c']);
const TUTOR_STORAGE_KEY = 'eduvle.studio.tutorDockWidth';
const AUTO_TUCK_THRESHOLD = 440;

function readInitialTutorWidth() {
  if (typeof window === 'undefined') return 380;
  try {
    const raw = window.localStorage.getItem(TUTOR_STORAGE_KEY);
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return 380;
    return Math.min(560, Math.max(300, Math.round(parsed)));
  } catch {
    return 380;
  }
}

const RAIL_SECTIONS = [
  { id: 'lessons', label: 'Lessons', icon: BookOpen, shortcut: '1' },
  { id: 'worksheets', label: 'Worksheets', icon: FileSpreadsheet, shortcut: '2' },
  { id: 'practicals', label: 'Practicals', icon: FlaskConical, shortcut: '3' },
  { id: 'quiz', label: 'Quiz', icon: CheckSquare, shortcut: '4' },
];

const CHAPTER_BLOCKS = [
  {
    id: 'block-1',
    shortLabel: 'Block 1',
    label: 'Distance-Time & Speed',
    specBadge: '1.3–1.4',
    bookPages: 'ch. 1 · pp. 5–8',
    xp: 25,
  },
  {
    id: 'block-2',
    shortLabel: 'Block 2',
    label: 'Practical & Acceleration',
    specBadge: '1.5–1.6',
    bookPages: 'ch. 1 · pp. 9–12',
    xp: 25,
  },
  {
    id: 'block-3',
    shortLabel: 'Block 3',
    label: 'Velocity-Time Graphs',
    specBadge: '1.7–1.9',
    bookPages: 'ch. 1 · pp. 13–15',
    xp: 25,
  },
  {
    id: 'block-4',
    shortLabel: 'Block 4',
    label: 'Uniform Acceleration',
    specBadge: '1.10',
    bookPages: 'ch. 1 · pp. 16–17',
    xp: 25,
  },
];

const GRAPH_POINTS = [
  {
    id: 'P0',
    t: 0.0,
    d: 0.0,
    segmentGradient: 'Start (t = 0.0 s)',
    interpretation: 'Origin — toy car at rest at reference mark d = 0.0 m.',
    specRef: '1.3',
    tutorReply:
      'At P0 (0.0 s, 0.0 m) the car is at the starting line. Always check whether a d-t graph begins at the origin before computing total distance.',
  },
  {
    id: 'P1',
    t: 4.0,
    d: 6.0,
    segmentGradient: '1.5 m/s (P0 → P1)',
    interpretation: 'Constant positive gradient — steady speed of 1.5 m/s.',
    specRef: '1.3',
    tutorReply:
      'From P0 to P1, Δd = 6.0 m and Δt = 4.0 s, so the gradient is 6.0 / 4.0 = 1.5 m/s. A straight sloped line on a d-t graph always means constant speed.',
  },
  {
    id: 'P2',
    t: 7.0,
    d: 6.0,
    segmentGradient: '0.0 m/s (P1 → P2)',
    interpretation: 'Zero gradient (horizontal) — stationary for 3.0 s.',
    specRef: '1.3',
    tutorReply:
      'Between P1 and P2, distance stays at 6.0 m while time advances from 4.0 s to 7.0 s. Zero gradient on a d-t graph means zero speed (at rest).',
  },
  {
    id: 'P3',
    t: 10.0,
    d: 12.0,
    segmentGradient: '2.0 m/s (P2 → P3)',
    interpretation: 'Steeper straight line — faster steady speed of 2.0 m/s.',
    specRef: '1.4',
    tutorReply:
      'From P2 to P3, Δd = 6.0 m in Δt = 3.0 s, giving a steeper gradient of 2.0 m/s. Notice overall average speed is 12.0 m / 10.0 s = 1.2 m/s.',
  },
];

const SELF_CHECK_OPTIONS = [
  { id: 'a', value: '0.67 m/s', note: 'Inverted formula (t / s)' },
  { id: 'b', value: '1.5 m/s', note: 'Correct (4.5 m ÷ 3.0 s)' },
  { id: 'c', value: '7.5 m/s', note: 'Added values instead of dividing' },
  { id: 'd', value: '13.5 m/s', note: 'Multiplied s × t' },
];

// SVG geometry helpers for 0..10 s (x) and 0..12 m (y)
const SVG_W = 560;
const SVG_H = 240;
const PAD = { left: 48, right: 24, top: 20, bottom: 36 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function toSvgX(t) {
  return PAD.left + (t / 10) * PLOT_W;
}

function toSvgY(d) {
  return PAD.top + PLOT_H - (d / 12) * PLOT_H;
}

export default function StudioShellPreview() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawVariant = (searchParams.get('variant') || 'a').toLowerCase();
  const variant = VALID_VARIANTS.has(rawVariant) ? rawVariant : 'a';

  const [activeSection, setActiveSection] = useState('lessons');
  const [activeBlockId, setActiveBlockId] = useState('block-1');
  const [completedBlocks, setCompletedBlocks] = useState([]);
  const [isSideMenuOpen, setIsSideMenuOpen] = useState(true);
  const [isTutorOpen, setIsTutorOpen] = useState(true);
  const [tutorWidth, setTutorWidth] = useState(readInitialTutorWidth);
  const [isCommandOpen, setIsCommandOpen] = useState(false);

  // Interactive preview state inside Block 1
  const [selectedPointId, setSelectedPointId] = useState('P1');
  const [selectedOption, setSelectedOption] = useState(null);
  const [selfCheckStatus, setSelfCheckStatus] = useState('idle'); // 'idle' | 'correct' | 'remediate'
  const [focusedContext, setFocusedContext] = useState({
    label: 'Block 1 · Spec 1.3',
    detail: 'Click any point on the d-t graph or the Self-Check card to focus AI Tutor context.',
    specRef: '1.3',
    citation: 'BLK-01',
    suggestedPrompts: [
      'Why does gradient equal speed on a d-t graph?',
      'Contrast distance vs displacement using the classroom loop.',
    ],
  });

  const autoTuckedRef = useRef(false);

  const setVariant = useCallback(
    (next) => {
      if (!VALID_VARIANTS.has(next)) return;
      setSearchParams({ variant: next }, { replace: true });
      if (next === 'b' && isTutorOpen && tutorWidth > AUTO_TUCK_THRESHOLD) {
        autoTuckedRef.current = true;
        setIsSideMenuOpen(false);
      } else if (next === 'a') {
        autoTuckedRef.current = false;
        setIsSideMenuOpen(true);
      }
    },
    [setSearchParams, isTutorOpen, tutorWidth]
  );

  const handleTutorWidthChange = useCallback(
    (nextWidth) => {
      setTutorWidth(nextWidth);
      if (variant === 'b' && isTutorOpen) {
        if (nextWidth > AUTO_TUCK_THRESHOLD && isSideMenuOpen) {
          autoTuckedRef.current = true;
          setIsSideMenuOpen(false);
        } else if (nextWidth <= AUTO_TUCK_THRESHOLD && autoTuckedRef.current) {
          autoTuckedRef.current = false;
          setIsSideMenuOpen(true);
        }
      }
    },
    [variant, isTutorOpen, isSideMenuOpen]
  );

  const handleToggleSideMenu = useCallback(() => {
    autoTuckedRef.current = false;
    setIsSideMenuOpen((prev) => !prev);
  }, []);

  const handleToggleTutor = useCallback(() => {
    setIsTutorOpen((prev) => !prev);
  }, []);

  const handleOpenCommandPalette = useCallback(() => {
    setIsCommandOpen(true);
  }, []);

  const activeBlock = useMemo(
    () => CHAPTER_BLOCKS.find((b) => b.id === activeBlockId) || CHAPTER_BLOCKS[0],
    [activeBlockId]
  );

  const selectedPoint = useMemo(
    () => GRAPH_POINTS.find((pt) => pt.id === selectedPointId) || GRAPH_POINTS[1],
    [selectedPointId]
  );

  const totalXp = completedBlocks.length * 25;

  const focusOnGraphPoint = (pt) => {
    setSelectedPointId(pt.id);
    setFocusedContext({
      label: `d-t Graph · ${pt.id} (${pt.t.toFixed(1)} s, ${pt.d.toFixed(1)} m)`,
      detail: `${pt.segmentGradient} — ${pt.interpretation}`,
      specRef: pt.specRef,
      citation: 'FIG-01',
      tutorReply: pt.tutorReply,
      suggestedPrompts: [
        `Explain the gradient at ${pt.id}`,
        'How would this segment look on a v-t graph?',
      ],
    });
  };

  const focusOnSelfCheck = () => {
    setFocusedContext({
      label: 'Self-Check · Block 1 · Spec 1.4',
      detail: 'A toy car moves 4.5 m in 3.0 s at steady speed. Calculate average speed.',
      specRef: '1.4',
      citation: 'BLK-01',
      tutorReply:
        'Start by listing givens: s = 4.5 m, t = 3.0 s. Substitute into v = s / t = 4.5 / 3.0 = 1.5 m/s.',
      suggestedPrompts: [
        'Walk me through rearranging v = s / t for t',
        'Why are units required in every substitution line?',
      ],
    });
  };

  const focusOnExaminerAlert = () => {
    setFocusedContext({
      label: 'Examiner Alert · EXM-1.6 · 4PH1/1PR',
      detail: 'Stating the formula and substituting given values recovers method marks.',
      specRef: '1.6',
      citation: 'EXM-1.6',
      tutorReply:
        'Edexcel examiners award a mark for simply writing the correct equation and substituting numbers before rearranging. Never leave a calculation blank.',
      suggestedPrompts: [
        'Show how method marks are awarded on Spec 1.4 & 1.6 questions',
      ],
    });
  };

  const handleCheckAnswer = () => {
    if (!selectedOption) return;
    if (selectedOption === 'b') {
      setSelfCheckStatus('correct');
      setCompletedBlocks((prev) => (prev.includes('block-1') ? prev : [...prev, 'block-1']));
      focusOnSelfCheck();
    } else {
      setSelfCheckStatus('remediate');
      focusOnSelfCheck();
    }
  };

  const sideMenuGroups = useMemo(
    () => [
      {
        id: 'learning-blocks',
        label: 'Learning Blocks',
        items: CHAPTER_BLOCKS.map((b) => ({
          id: b.id,
          label: `${b.shortLabel} · ${b.label}`,
          specBadge: b.specBadge,
          type: 'block',
        })),
      },
      {
        id: 'chapter-surfaces',
        label: 'Chapter Surfaces',
        items: [
          { id: 'surface-worksheets', label: 'Worksheet 1 (Q1–Q6)', specBadge: 'PDF', section: 'worksheets' },
          { id: 'surface-practicals', label: 'Practical: Motion Lab', specBadge: '1.5', section: 'practicals' },
          { id: 'surface-quiz', label: 'MCQ 1 Retrieval Set', specBadge: '1.3–1.10', section: 'quiz' },
        ],
      },
    ],
    []
  );

  const handleSideMenuSelect = (item) => {
    if (item.section) {
      setActiveSection(item.section);
      setFocusedContext({
        label: `${item.label} · Spec ${item.specBadge}`,
        detail: `Switched workspace to ${item.label}.`,
        specRef: item.specBadge,
        citation: 'CH1-MAP',
      });
      return;
    }
    setActiveSection('lessons');
    setActiveBlockId(item.id);
    const blk = CHAPTER_BLOCKS.find((b) => b.id === item.id);
    if (blk) {
      setFocusedContext({
        label: `${blk.shortLabel} · Spec ${blk.specBadge}`,
        detail: `${blk.label} (${blk.bookPages}).`,
        specRef: blk.specBadge,
        citation: `BLK-0${CHAPTER_BLOCKS.indexOf(blk) + 1}`,
      });
    }
  };

  const commandItems = useMemo(
    () => [
      ...CHAPTER_BLOCKS.map((b, idx) => ({
        id: `cmd-${b.id}`,
        group: 'Learning Blocks',
        title: `${b.shortLabel}: ${b.label}`,
        subtitle: `Pearson Student Book ${b.bookPages}`,
        specBadge: b.specBadge,
        icon: BookOpen,
        keywords: `block ${idx + 1} lesson ${b.specBadge}`,
        action: () => {
          setActiveSection('lessons');
          setActiveBlockId(b.id);
        },
      })),
      {
        id: 'cmd-worksheets',
        group: 'Chapter Surfaces',
        title: 'Worksheet 1 — Movement and Position',
        subtitle: 'PDF + OpenKB practice surface (Q1–Q6)',
        specBadge: 'Worksheet',
        icon: FileSpreadsheet,
        keywords: 'worksheet pdf calculations',
        action: () => setActiveSection('worksheets'),
      },
      {
        id: 'cmd-practicals',
        group: 'Chapter Surfaces',
        title: 'Practical — Ramp, Trolley & 50 Hz Ticker-Timer',
        subtitle: 'Interactive Simulation + VMR AO3 debrief',
        specBadge: '1.5',
        icon: FlaskConical,
        keywords: 'practical simulation ticker timer ramp',
        action: () => setActiveSection('practicals'),
      },
      {
        id: 'cmd-quiz',
        group: 'Chapter Surfaces',
        title: 'Chapter 1 Quiz — MCQ 1 Set',
        subtitle: 'Edexcel 4XPH1 exam-style retrieval check',
        specBadge: '1.3–1.10',
        icon: CheckSquare,
        keywords: 'quiz mcq exam test',
        action: () => setActiveSection('quiz'),
      },
      {
        id: 'cmd-var-a',
        group: 'Shell Layout Variants',
        title: 'Switch to Variant A — Classic Supabase Studio',
        subtitle: '48px icon rail + collapsible 232px syllabus tree',
        specBadge: 'Variant A',
        icon: Sliders,
        keywords: 'variant a studio rail',
        action: () => setVariant('a'),
      },
      {
        id: 'cmd-var-b',
        group: 'Shell Layout Variants',
        title: 'Switch to Variant B — Ultra-Calm Focus',
        subtitle: 'Single unified sidebar (auto-tucks when Tutor > 440px)',
        specBadge: 'Variant B',
        icon: Sliders,
        keywords: 'variant b calm focus',
        action: () => setVariant('b'),
      },
      {
        id: 'cmd-var-c',
        group: 'Shell Layout Variants',
        title: 'Switch to Variant C — Studio Rail + Top Block Stepper',
        subtitle: '48px icon rail + horizontal block stepper bar',
        specBadge: 'Variant C',
        icon: Sliders,
        keywords: 'variant c stepper',
        action: () => setVariant('c'),
      },
    ],
    [setVariant]
  );

  const breadcrumbs = useMemo(() => {
    const base = [{ label: 'Unit 1' }, { label: 'Ch. 1 Movement & Position' }];
    if (activeSection === 'lessons') {
      base.push({ label: `${activeBlock.shortLabel} · ${activeBlock.label}`, active: true });
    } else {
      const labels = {
        worksheets: 'Worksheets',
        practicals: 'Practicals',
        quiz: 'Quiz',
        settings: 'Settings',
      };
      base.push({ label: labels[activeSection] || 'Workspace', active: true });
    }
    return base;
  }, [activeSection, activeBlock]);

  const showSideMenu = variant === 'a' || variant === 'b';
  const isAutoTuckedInB =
    variant === 'b' && !isSideMenuOpen && isTutorOpen && tutorWidth > AUTO_TUCK_THRESHOLD;

  const polylinePoints = GRAPH_POINTS.map((pt) => `${toSvgX(pt.t)},${toSvgY(pt.d)}`).join(' ');

  return (
    <StudioShell
      onOpenCommandPalette={handleOpenCommandPalette}
      onToggleTutor={handleToggleTutor}
      topBar={
        <StudioTopBar
          breadcrumbs={breadcrumbs}
          specBadge={activeSection === 'lessons' ? `Spec ${activeBlock.specBadge}` : 'Spec 1.3–1.10'}
          showSidebarToggle={showSideMenu}
          isSideMenuOpen={isSideMenuOpen}
          onToggleSideMenu={handleToggleSideMenu}
          autoTuckedNotice={isAutoTuckedInB}
          onOpenCommandPalette={handleOpenCommandPalette}
          progressSummary={{
            completedBlocks: completedBlocks.length,
            totalBlocks: CHAPTER_BLOCKS.length,
            specRange: '1.3–1.10',
            totalXp,
          }}
          isTutorOpen={isTutorOpen}
          onToggleTutor={handleToggleTutor}
        />
      }
      iconRail={
        variant === 'a' || variant === 'c' ? (
          <IconRail
            items={RAIL_SECTIONS}
            activeId={activeSection}
            onSelect={(id) => {
              setActiveSection(id);
              setFocusedContext({
                label: `${id.charAt(0).toUpperCase() + id.slice(1)} · Chapter 1`,
                detail: 'Navigated via studio icon rail.',
                specRef: '1.3–1.10',
                citation: 'CH1',
              });
            }}
          />
        ) : null
      }
      sideMenu={
        showSideMenu ? (
          <InnerSideMenu
            mode={variant === 'b' ? 'unified' : 'tree'}
            isOpen={isSideMenuOpen}
            onToggle={handleToggleSideMenu}
            groups={sideMenuGroups}
            activeItemId={
              activeSection === 'lessons'
                ? activeBlockId
                : `surface-${activeSection}`
            }
            onSelectItem={handleSideMenuSelect}
            completedIds={completedBlocks}
            sections={RAIL_SECTIONS}
            activeSectionId={activeSection}
            onSelectSection={(secId) => setActiveSection(secId)}
            progress={{
              completedBlocks: completedBlocks.length,
              totalBlocks: CHAPTER_BLOCKS.length,
              totalXp,
            }}
            autoTuckedHint={variant === 'b'}
          />
        ) : null
      }
      topStepper={
        variant === 'c' && activeSection === 'lessons' ? (
          <div
            role="tablist"
            aria-label="Chapter 1 Learning Blocks"
            className="h-9 shrink-0 bg-[#0A0A0A] border-b border-white/[0.08] px-4 flex items-center gap-1 overflow-x-auto scrollbar-thin select-none"
          >
            {CHAPTER_BLOCKS.map((blk) => {
              const isActive = activeBlockId === blk.id;
              const isDone = completedBlocks.includes(blk.id);
              return (
                <button
                  key={blk.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveBlockId(blk.id)}
                  className={[
                    'relative h-7 px-2.5 rounded-md border text-[12px] font-medium flex items-center gap-2 whitespace-nowrap transition-all duration-150 ease-out',
                    isActive
                      ? 'bg-[#0D0D0D] text-white border-white/[0.12]'
                      : 'bg-transparent text-[#8A8F98] border-transparent hover:text-[#F5F5F5] hover:bg-[#161616] hover:border-white/[0.08]',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'w-1.5 h-1.5 rounded-full',
                      isDone
                        ? 'bg-[#22C55E]'
                        : isActive
                          ? 'bg-[#00D4AA]'
                          : 'bg-[#4B5563]',
                    ].join(' ')}
                  />
                  <span>{blk.shortLabel}</span>
                  <span className="font-studio-mono tabular-nums text-[10.5px] text-[#6B7280]">
                    {blk.specBadge}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null
      }
      tutorDock={
        <ResizableTutorDock
          isOpen={isTutorOpen}
          onToggle={handleToggleTutor}
          width={tutorWidth}
          onWidthChange={handleTutorWidthChange}
          storageKey={TUTOR_STORAGE_KEY}
          focusedContext={focusedContext}
          onClearFocus={() =>
            setFocusedContext({
              label: `${activeBlock.shortLabel} · Spec ${activeBlock.specBadge}`,
              detail: `${activeBlock.label} (${activeBlock.bookPages}).`,
              specRef: activeBlock.specBadge,
              citation: 'BLK-01',
            })
          }
        />
      }
      overlaySlot={
        <>
          <CommandPalette
            isOpen={isCommandOpen}
            onClose={() => setIsCommandOpen(false)}
            items={commandItems}
            onSelect={(item) => item.action?.()}
          />

          {/* Floating dev variant switcher */}
          <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 bg-[#0D0D0D]/95 border border-white/[0.12] rounded-md px-1.5 py-1 flex items-center gap-1 select-none backdrop-blur-sm shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
            <span className="px-1.5 py-0.5 rounded bg-[#00D4AA]/10 border border-[#00D4AA]/25 font-studio-mono text-[10px] text-[#00D4AA] tracking-wider">
              DEV
            </span>
            {[
              { id: 'a', label: 'A · Studio Rail' },
              { id: 'b', label: 'B · Calm Focus' },
              { id: 'c', label: 'C · Top Stepper' },
            ].map((v) => {
              const active = variant === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVariant(v.id)}
                  className={[
                    'px-2.5 py-1 rounded text-[11.5px] font-medium border transition-all duration-150 ease-out whitespace-nowrap',
                    active
                      ? 'bg-[#161616] text-white border-[#00D4AA]/40'
                      : 'bg-transparent text-[#8A8F98] border-transparent hover:text-[#F5F5F5] hover:bg-[#151515]',
                  ].join(' ')}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </>
      }
    >
      {/* Center Workspace Content */}
      <div className="max-w-[780px] mx-auto px-6 py-7 pb-20 space-y-6">
        {activeSection === 'lessons' && activeBlockId === 'block-1' && (
          <>
            {/* Block Header */}
            <header className="pb-5 border-b border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-studio-mono text-[11px] uppercase tracking-[0.06em] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-2 py-0.5 rounded">
                    Learning Block 1
                  </span>
                  <span className="font-studio-mono tabular-nums text-[11px] text-[#9CA3AF] bg-[#0D0D0D] border border-white/[0.08] px-2 py-0.5 rounded">
                    Spec 1.3 · 1.4
                  </span>
                  <span className="font-studio-mono text-[11px] text-[#6B7280]">
                    Pearson {activeBlock.bookPages}
                  </span>
                </div>

                <span
                  className={[
                    'font-studio-mono tabular-nums text-[11px] px-2 py-0.5 rounded border',
                    completedBlocks.includes('block-1')
                      ? 'text-[#22C55E] bg-[#22C55E]/[0.08] border-[#22C55E]/25'
                      : 'text-[#8A8F98] bg-[#0D0D0D] border-white/[0.08]',
                  ].join(' ')}
                >
                  {completedBlocks.includes('block-1') ? 'Completed · +25 XP' : 'In Progress · 25 XP'}
                </span>
              </div>

              <h1 className="font-studio-display text-2xl font-semibold tracking-tight text-[#F5F5F5]">
                Distance-Time Graphs &amp; Average Speed
              </h1>

              <p className="text-[15px] leading-[1.68] text-[#9CA3AF]">
                Plot and explain distance-time (<code className="font-studio-mono text-[13.5px] text-[#F5F5F5]">d-t</code>) graphs, and calculate average speed using{' '}
                <code className="font-studio-mono text-[13.5px] text-[#00D4AA]">v = s / t</code>. On any{' '}
                <code className="font-studio-mono text-[13.5px] text-[#F5F5F5]">d-t</code> graph, the{' '}
                <strong className="font-medium text-[#F5F5F5]">gradient equals speed</strong>: steeper lines represent faster motion, and a flat horizontal line indicates the object is stationary.
              </p>
            </header>

            {/* Core Concept Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#0D0D0D] border border-white/[0.08] rounded-md p-4 space-y-1.5">
                <div className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#6B7280]">
                  Spec 1.4 · Core Relationship
                </div>
                <div className="font-studio-mono tabular-nums text-[15px] text-[#00D4AA]">
                  v = s / t
                </div>
                <p className="text-[14.5px] leading-relaxed text-[#9CA3AF]">
                  Average speed (<code className="font-studio-mono text-[13px] text-[#F5F5F5]">m/s</code>) is total distance moved divided by time taken. Speed is a <strong className="font-medium text-[#F5F5F5]">scalar</strong> quantity.
                </p>
              </div>

              <div className="bg-[#0D0D0D] border border-white/[0.08] rounded-md p-4 space-y-1.5">
                <div className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#6B7280]">
                  Spec 1.3 · Graph Interpretation
                </div>
                <div className="font-studio-mono tabular-nums text-[15px] text-[#F5F5F5]">
                  gradient = Δd / Δt
                </div>
                <p className="text-[14.5px] leading-relaxed text-[#9CA3AF]">
                  Straight sloped segment = steady speed. Horizontal segment = rest (<code className="font-studio-mono text-[13px] text-[#F5F5F5]">0 m/s</code>). Curve getting steeper = speeding up.
                </p>
              </div>
            </section>

            {/* Interactive Clickable d-t Graph Preview */}
            <section className="bg-[#0D0D0D] border border-white/[0.08] rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2 select-none">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#00D4AA]" />
                  <span className="font-studio-display text-[13px] font-medium text-[#F5F5F5]">
                    Interactive Distance-Time Graph
                  </span>
                  <span className="font-studio-mono text-[11px] text-[#6B7280]">
                    Click any vertex to inspect &amp; sync Tutor
                  </span>
                </div>
                <span className="font-studio-mono tabular-nums text-[11.5px] text-[#00D4AA]">
                  {selectedPoint.id}: ({selectedPoint.t.toFixed(1)} s, {selectedPoint.d.toFixed(1)} m) · {selectedPoint.segmentGradient}
                </span>
              </div>

              <div className="p-4 space-y-3">
                <svg
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  role="img"
                  aria-label="Interactive distance-time graph with clickable data points"
                  className="w-full h-auto bg-[#050505] border border-white/[0.06] rounded"
                >
                  {/* Gridlines */}
                  {[0, 2, 4, 6, 8, 10].map((tVal) => (
                    <g key={`x-${tVal}`}>
                      <line
                        x1={toSvgX(tVal)}
                        y1={PAD.top}
                        x2={toSvgX(tVal)}
                        y2={PAD.top + PLOT_H}
                        stroke="rgba(255,255,255,0.06)"
                        strokeWidth="1"
                      />
                      <text
                        x={toSvgX(tVal)}
                        y={SVG_H - 12}
                        textAnchor="middle"
                        fill="#6B7280"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {tVal}s
                      </text>
                    </g>
                  ))}

                  {[0, 3, 6, 9, 12].map((dVal) => (
                    <g key={`y-${dVal}`}>
                      <line
                        x1={PAD.left}
                        y1={toSvgY(dVal)}
                        x2={PAD.left + PLOT_W}
                        y2={toSvgY(dVal)}
                        stroke="rgba(255,255,255,0.06)"
                        strokeWidth="1"
                      />
                      <text
                        x={PAD.left - 8}
                        y={toSvgY(dVal) + 3}
                        textAnchor="end"
                        fill="#6B7280"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {dVal}m
                      </text>
                    </g>
                  ))}

                  {/* Axes */}
                  <line
                    x1={PAD.left}
                    y1={PAD.top}
                    x2={PAD.left}
                    y2={PAD.top + PLOT_H}
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={PAD.left}
                    y1={PAD.top + PLOT_H}
                    x2={PAD.left + PLOT_W}
                    y2={PAD.top + PLOT_H}
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1.2"
                  />

                  {/* Active point crosshairs */}
                  <line
                    x1={toSvgX(selectedPoint.t)}
                    y1={toSvgY(selectedPoint.d)}
                    x2={toSvgX(selectedPoint.t)}
                    y2={PAD.top + PLOT_H}
                    stroke="#00D4AA"
                    strokeOpacity="0.4"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <line
                    x1={PAD.left}
                    y1={toSvgY(selectedPoint.d)}
                    x2={toSvgX(selectedPoint.t)}
                    y2={toSvgY(selectedPoint.d)}
                    stroke="#00D4AA"
                    strokeOpacity="0.4"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />

                  {/* Oscilloscope trace */}
                  <polyline
                    fill="none"
                    stroke="#00D4AA"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />

                  {/* Clickable data vertices */}
                  {GRAPH_POINTS.map((pt) => {
                    const cx = toSvgX(pt.t);
                    const cy = toSvgY(pt.d);
                    const isSelected = pt.id === selectedPoint.id;
                    return (
                      <g
                        key={pt.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect point ${pt.id} at ${pt.t} seconds, ${pt.d} metres`}
                        onClick={() => focusOnGraphPoint(pt)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            focusOnGraphPoint(pt);
                          }
                        }}
                        className="cursor-pointer focus:outline-none"
                      >
                        <circle cx={cx} cy={cy} r="14" fill="transparent" />
                        {isSelected && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r="9"
                            fill="rgba(0, 212, 170, 0.16)"
                            stroke="#00D4AA"
                            strokeWidth="1"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSelected ? 5 : 4}
                          fill={isSelected ? '#00D4AA' : '#0D0D0D'}
                          stroke="#00D4AA"
                          strokeWidth="1.75"
                        />
                        <text
                          x={cx}
                          y={cy - 11}
                          textAnchor="middle"
                          fill={isSelected ? '#F5F5F5' : '#8A8F98'}
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {pt.id}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Accessible point selector pills + live interpretation */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 select-none">
                    {GRAPH_POINTS.map((pt) => {
                      const active = pt.id === selectedPoint.id;
                      return (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() => focusOnGraphPoint(pt)}
                          className={[
                            'px-2 py-1 rounded-md border font-studio-mono tabular-nums text-[11.5px] transition-all duration-150',
                            active
                              ? 'bg-[#141414] text-white border-[#00D4AA]/50'
                              : 'bg-[#0A0A0A] text-[#8A8F98] border-white/[0.08] hover:text-[#F5F5F5] hover:bg-[#151515]',
                          ].join(' ')}
                        >
                          {pt.id} ({pt.t}s, {pt.d}m)
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[12.5px] text-[#9CA3AF]">
                    {selectedPoint.interpretation}
                  </p>
                </div>
              </div>
            </section>

            {/* Guided Practice (I Do) */}
            <section className="bg-[#0D0D0D] border border-white/[0.08] rounded-md p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 select-none">
                <div className="flex items-center gap-2">
                  <span className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#6C5CE7] bg-[#6C5CE7]/10 border border-[#6C5CE7]/30 px-1.5 py-0.5 rounded">
                    Guided Practice · I Do
                  </span>
                  <span className="font-studio-mono text-[11px] text-[#6B7280]">Spec 1.4</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFocusedContext({
                      label: 'Guided Practice · Spec 1.4',
                      detail: 'Runner covers 100 m in 12.5 s -> v = 8.0 m/s.',
                      specRef: '1.4',
                      citation: 'WE-01',
                      tutorReply:
                        'Notice how listing givens (s = 100 m, t = 12.5 s) before substituting keeps units transparent.',
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11.5px] font-studio-mono text-[#8A8F98] hover:text-[#00D4AA] px-2 py-1 rounded hover:bg-[#161616] transition-colors duration-150"
                >
                  <Crosshair className="w-3 h-3" strokeWidth={1.5} />
                  <span>Focus in Tutor</span>
                </button>
              </div>

              <p className="text-[15px] leading-relaxed text-[#E5E7EB]">
                A runner covers <span className="font-studio-mono tabular-nums text-[#F5F5F5]">100 m</span> in{' '}
                <span className="font-studio-mono tabular-nums text-[#F5F5F5]">12.5 s</span>. Calculate the runner&apos;s average speed.
              </p>

              <div className="bg-[#0A0A0A] border border-white/[0.06] rounded p-3 font-studio-mono tabular-nums text-[13px] space-y-1 text-[#D1D5DB]">
                <div>1. List givens: s = 100 m, t = 12.5 s</div>
                <div>2. State equation: v = s / t</div>
                <div className="text-[#00D4AA]">3. Substitute &amp; evaluate: v = 100 / 12.5 = 8.0 m/s</div>
              </div>
            </section>

            {/* Examiner Alert */}
            <section className="bg-[#0D0D0D] border border-white/[0.08] border-l-2 border-l-[#FF6B35] rounded-md p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 select-none">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#FF6B35]" strokeWidth={1.5} />
                  <span className="font-studio-mono text-[11px] uppercase tracking-[0.07em] text-[#FF6B35]">
                    Examiner Alert · EXM-1.6 · 4PH1/1PR
                  </span>
                </div>
                <button
                  type="button"
                  onClick={focusOnExaminerAlert}
                  className="text-[11.5px] font-studio-mono text-[#8A8F98] hover:text-[#FF6B35] px-2 py-1 rounded hover:bg-[#161616] transition-colors duration-150"
                >
                  Discuss in Tutor
                </button>
              </div>
              <p className="text-[14.5px] leading-relaxed text-[#D1D5DB] italic">
                &ldquo;About a third of candidates scored no marks, yet could have scored something by stating the correct formula relating acceleration, change in velocity and time taken and substituting in the given values.&rdquo;
              </p>
            </section>

            {/* Calm Inline Self-Check Card */}
            <section
              onClick={focusOnSelfCheck}
              className="bg-[#0D0D0D] border border-white/[0.08] hover:border-white/[0.14] rounded-md p-4 space-y-3.5 transition-colors duration-150"
            >
              <div className="flex items-center justify-between gap-2 select-none">
                <div className="flex items-center gap-2">
                  <span className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/20 px-1.5 py-0.5 rounded">
                    Self-Check · Block 1 Close
                  </span>
                  <span className="font-studio-mono text-[11px] text-[#6B7280]">Spec 1.4</span>
                </div>
                <span className="font-studio-mono text-[11px] text-[#6B7280]">
                  Soft-gated · +25 XP
                </span>
              </div>

              <p className="text-[15px] leading-relaxed text-[#F5F5F5]">
                A toy car moves <span className="font-studio-mono tabular-nums">4.5 m</span> in{' '}
                <span className="font-studio-mono tabular-nums">3.0 s</span> at steady speed. What is its average speed?
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 select-none">
                {SELF_CHECK_OPTIONS.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOption(opt.id);
                        setSelfCheckStatus('idle');
                        focusOnSelfCheck();
                      }}
                      className={[
                        'px-3 py-2 rounded-md border font-studio-mono tabular-nums text-[13px] text-left transition-all duration-150',
                        chosen
                          ? 'bg-[#161616] text-white border-[#00D4AA]/60'
                          : 'bg-[#0A0A0A] text-[#9CA3AF] border-white/[0.08] hover:text-[#F5F5F5] hover:bg-[#151515]',
                      ].join(' ')}
                    >
                      {opt.value}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={!selectedOption}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCheckAnswer();
                  }}
                  className="h-8 px-3.5 rounded-md bg-[#00D4AA]/15 hover:bg-[#00D4AA]/25 border border-[#00D4AA]/40 text-[#00D4AA] text-[12.5px] font-medium disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150 select-none"
                >
                  Check Answer
                </button>

                {selfCheckStatus === 'correct' && (
                  <div className="flex items-center gap-1.5 text-[13px] text-[#22C55E]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>
                      Correct: <span className="font-studio-mono tabular-nums">4.5 / 3.0 = 1.5 m/s</span>. Block 1 marked complete (+25 XP).
                    </span>
                  </div>
                )}

                {selfCheckStatus === 'remediate' && (
                  <div className="flex items-center gap-2 text-[13px] text-[#FF6B35]">
                    <span>
                      Not quite — recall <code className="font-studio-mono">v = s / t</code> with <code className="font-studio-mono">s = 4.5 m</code>, <code className="font-studio-mono">t = 3.0 s</code>. You can still browse freely.
                    </span>
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {activeSection === 'lessons' && activeBlockId !== 'block-1' && (
          <section className="bg-[#0D0D0D] border border-white/[0.08] rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-studio-mono text-[11px] uppercase tracking-[0.07em] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-2 py-0.5 rounded">
                {activeBlock.shortLabel} · Spec {activeBlock.specBadge}
              </span>
              <span className="font-studio-mono text-[11px] text-[#6B7280]">
                Pearson {activeBlock.bookPages}
              </span>
            </div>
            <h1 className="font-studio-display text-2xl font-semibold text-[#F5F5F5]">
              {activeBlock.label}
            </h1>
            <p className="text-[15px] leading-relaxed text-[#9CA3AF]">
              Shell layout preview for {activeBlock.shortLabel}. In Issue #14, this slot mounts the parsed Marp Learning Block cadence, Guided Practice, and interactive kinematics SVG engine.
            </p>
            <button
              type="button"
              onClick={() => setActiveBlockId('block-1')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141414] hover:bg-[#1B1B1B] border border-white/[0.1] text-xs font-medium text-[#F5F5F5] transition-colors duration-150"
            >
              <span>Return to Block 1 Preview</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} />
            </button>
          </section>
        )}

        {activeSection !== 'lessons' && (
          <section className="bg-[#0D0D0D] border border-white/[0.08] rounded-md p-6 space-y-3">
            <span className="font-studio-mono text-[11px] uppercase tracking-[0.07em] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-2 py-0.5 rounded">
              {activeSection}
            </span>
            <h1 className="font-studio-display text-xl font-semibold text-[#F5F5F5] capitalize">
              {activeSection === 'practicals'
                ? 'Practical: Motion Lab & Simulation (Spec 1.5)'
                : activeSection === 'worksheets'
                  ? 'Worksheet 1 — Movement and Position'
                  : activeSection === 'quiz'
                    ? 'Chapter 1 Quiz — MCQ 1'
                    : 'Studio Preferences'}
            </h1>
            <p className="text-[14.5px] leading-relaxed text-[#9CA3AF]">
              Prototype surface placeholder verifying that navigation chrome, breadcrumbs, and the right-hand <code className="font-studio-mono text-[#F5F5F5]">ResizableTutorDock</code> remain locked and smooth across all chapter sections.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveSection('lessons');
                setActiveBlockId('block-1');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141414] hover:bg-[#1B1B1B] border border-white/[0.1] text-xs font-medium text-[#F5F5F5] transition-colors duration-150"
            >
              <span>Back to Learning Block 1</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} />
            </button>
          </section>
        )}
      </div>
    </StudioShell>
  );
}
