import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate, useParams } from 'react-router-dom';
import { BookOpen, CheckSquare, FileSpreadsheet, FlaskConical } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { CommandPalette } from '../components/studio';
import CalmTopBar from '../components/calm/CalmTopBar';
import ZpdFocusHome from '../components/calm/ZpdFocusHome';
import CalmSyllabusDrawer from '../components/calm/CalmSyllabusDrawer';
import CalmStudyWorkspace from '../components/calm/CalmStudyWorkspace';
import CalmTutorHost from '../components/calm/CalmTutorHost';
import { cleanStudentHeading } from '../lib/studentModeText';
import {
  canUseTeacherDevMode,
  isOpenPreviewMode,
  isPreviewGuestSession,
  resolveTeacherDevMode,
} from '../lib/authHelpers';
import {
  applyTheme,
  isCalmThemeRoute,
  resolveInitialTheme,
  restoreLegacyDarkTheme,
  subscribeToThemeChanges,
  toggleCalmTheme,
} from '../lib/theme';
import {
  CALM_TUTOR_WIDTH_STORAGE_KEY,
  CHAPTER_1_ID,
  buildCalmSyllabusGroups,
  computeZpdFocusState,
  getCalmDashboardTitle,
} from '../lib/zpdFocusLogic';
import { useCalmChapterData } from '../lib/useCalmChapterData';
import { prewarmBackendHealth } from '../lib/tutorClient';
import './dashboardCalm.css';

const VALID_SECTIONS = new Set(['lessons', 'practicals', 'worksheets', 'quiz']);

function readInitialTutorWidth() {
  if (typeof window === 'undefined') return 360;
  try {
    const parsed = Number(window.localStorage.getItem(CALM_TUTOR_WIDTH_STORAGE_KEY));
    if (!Number.isFinite(parsed) || parsed <= 0) return 360;
    return Math.min(520, Math.max(300, Math.round(parsed)));
  } catch {
    return 360;
  }
}

export default function CalmDashboardPage({ session = null, isOpenPreview = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { chapterId: routeChapterId } = useParams();
  const navigate = useNavigate();
  const currentUser = session?.user || null;
  const openPreviewActive = isOpenPreview || isOpenPreviewMode();
  const isPreviewGuest = isPreviewGuestSession(session, openPreviewActive || !session);
  const canToggleTeacherMode = canUseTeacherDevMode(currentUser, import.meta.env.DEV);

  // Shared CSP-safe Dark/Light theme engine (Pass 1 finalized tokens)
  const [theme, setTheme] = useState(() => resolveInitialTheme());
  const isLight = theme === 'light';

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => toggleCalmTheme(prev));
  }, []);

  useEffect(() => {
    applyTheme(theme, { persist: false, syncMeta: true });
  }, [theme]);

  useEffect(() => {
    const unsubscribe = subscribeToThemeChanges((nextTheme) => {
      setTheme(nextTheme);
    });
    return () => {
      unsubscribe();
      if (typeof window === 'undefined' || !isCalmThemeRoute(window.location.pathname)) {
        restoreLegacyDarkTheme();
      }
    };
  }, []);

  // View state: 'focus' (D2 ZPD Launchpad) vs 'study' (Active Study Shell)
  const initialMode = routeChapterId || searchParams.get('mode') === 'study' ? 'study' : 'focus';
  const rawSection = searchParams.get('section') || 'lessons';
  const initialSection = VALID_SECTIONS.has(rawSection) ? rawSection : 'lessons';

  const [viewMode, setViewMode] = useState(initialMode);
  const [activeSection, setActiveSection] = useState(initialSection);
  const [activeChapterId, setActiveChapterId] = useState(routeChapterId || CHAPTER_1_ID);

  useEffect(() => {
    if (routeChapterId) {
      setActiveChapterId(routeChapterId);
      setViewMode('study');
    }
  }, [routeChapterId]);

  // Calm chrome defaults: Syllabus Drawer & Hybrid D2 AI Tutor start collapsed (0px side chrome)
  const [isSyllabusOpen, setIsSyllabusOpen] = useState(false);
  const [isTutorOpen, setIsTutorOpen] = useState(false);
  const [tutorWidth, setTutorWidth] = useState(readInitialTutorWidth);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isRampMethodSheetOpen, setIsRampMethodSheetOpen] = useState(false);
  const [teacherModePref, setTeacherModePref] = useState(false);
  const isTeacherMode = resolveTeacherDevMode(currentUser, import.meta.env.DEV, teacherModePref);
  const [isTripleScience, setIsTripleScience] = useState(true);
  const [tutorStatusLabel, setTutorStatusLabel] = useState(null);
  useEffect(() => { if (!isPreviewGuest) prewarmBackendHealth(); }, [isPreviewGuest, isTutorOpen]);

  const [showWorksheetSearch, setShowWorksheetSearch] = useState(false);
  const [worksheetFocus, setWorksheetFocus] = useState(null);
  const [interactiveState, setInteractiveState] = useState(null);
  const [tutorContextUi, setTutorContextUi] = useState(null);
  const [suggestedPrompt, setSuggestedPrompt] = useState(null);

  const conceptCardRefs = useRef({});
  const syllabusBtnRef = useRef(null);

  const {
    units,
    chapters,
    isLoadingSyllabus,
    lesson,
    blocks,
    isUsingFallback,
    activeBlockId,
    setActiveBlockId,
    progressByBlockId,
    practicalResource,
    worksheetResource,
    isLoadingChapter,
    handleSaveBlockProgress,
  } = useCalmChapterData({ activeChapterId, currentUser, isPreviewGuest });

  // Ctrl+K Quick Jump & Ctrl+. AI Tutor toggle (never hijacking Ctrl+F)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '.') {
        e.preventDefault();
        setIsTutorOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === activeChapterId) || null,
    [chapters, activeChapterId]
  );
  const activeUnit = useMemo(
    () => units.find((u) => u.id === activeChapter?.unit_id) || units[0] || null,
    [units, activeChapter]
  );
  const chapterTitle = activeChapter?.title || lesson?.title || 'Movement and Position';
  const unitTitle = activeUnit?.title || 'Unit 1 · Forces and Motion';

  useEffect(() => {
    document.title = getCalmDashboardTitle({ viewMode, activeSection, chapterTitle });
  }, [viewMode, activeSection, chapterTitle]);

  const zpd = useMemo(
    () => computeZpdFocusState({ blocks, progressByBlockId, isTeacherMode, chapterTitle }),
    [blocks, progressByBlockId, isTeacherMode, chapterTitle]
  );

  const activeBlock = useMemo(
    () => blocks.find((b) => b.id === activeBlockId) || blocks[0] || null,
    [blocks, activeBlockId]
  );

  const completedBlockIds = useMemo(
    () => Object.values(progressByBlockId).filter((r) => r?.is_completed).map((r) => r.block_id),
    [progressByBlockId]
  );

  const progressSummary = useMemo(
    () => ({
      completedBlocks: zpd.completedCount,
      totalBlocks: zpd.totalBlocks,
      totalXp: zpd.totalXp,
    }),
    [zpd.completedCount, zpd.totalBlocks, zpd.totalXp]
  );

  const syllabusGroups = useMemo(
    () =>
      buildCalmSyllabusGroups({
        units,
        chapters,
        isTripleScience,
        fallbackUnitTitle: unitTitle,
        fallbackChapterTitle: chapterTitle,
      }),
    [units, chapters, isTripleScience, unitTitle, chapterTitle]
  );

  const updateRouteQuery = useCallback(
    (nextMode, nextSection) => {
      const next = new URLSearchParams(searchParams);
      if (nextMode === 'study') {
        next.set('mode', 'study');
        if (nextSection && VALID_SECTIONS.has(nextSection)) next.set('section', nextSection);
      } else {
        next.delete('mode');
        next.delete('section');
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const enterStudy = useCallback(
    (section = 'lessons', blockId = null) => {
      if (blockId) setActiveBlockId(blockId);
      setActiveSection(section);
      setViewMode('study');
      updateRouteQuery('study', section);
    },
    [setActiveBlockId, updateRouteQuery]
  );

  const returnToFocusHome = useCallback(() => {
    setViewMode('focus');
    updateRouteQuery('focus');
  }, [updateRouteQuery]);

  const handleSyncTutor = useCallback((telemetry, uiContext) => {
    setWorksheetFocus(null);
    setInteractiveState(telemetry || null);
    setTutorContextUi(uiContext || null);
    if (uiContext?.suggestedPrompt) setSuggestedPrompt(uiContext.suggestedPrompt);
    setIsTutorOpen(true);
  }, []);

  const handleWorksheetFocus = useCallback((focusObj) => {
    setInteractiveState(null);
    setWorksheetFocus(focusObj);
    if (focusObj) {
      const label = focusObj.asset_type
        ? `${focusObj.asset_type}${focusObj.page != null ? ` · p.${focusObj.page}` : ''}`
        : focusObj.concept
          ? `Concept: ${focusObj.concept}`
          : 'Worksheet Focus';
      setTutorContextUi({
        label,
        teacherLabel: label,
        detail: 'Focused from worksheet viewer: ask your tutor to explain or guide.',
      });
      setIsTutorOpen(true);
    } else {
      setTutorContextUi(null);
    }
  }, []);

  const handleClearFocus = useCallback(() => {
    setInteractiveState(null);
    setWorksheetFocus(null);
    setTutorContextUi(null);
    setSuggestedPrompt(null);
  }, []);

  const handleSignOut = useCallback(async () => {
    if (isPreviewGuest) {
      navigate('/auth');
      return;
    }
    try {
      await supabase.auth.signOut();
    } finally {
      window.location.assign('/auth');
    }
  }, [isPreviewGuest, navigate]);

  const commandItems = useMemo(() => {
    const items = blocks.map((blk) => ({
      id: `calm-cmd-blk-${blk.id}`,
      group: 'Chapter Learning Blocks',
      title: isTeacherMode ? blk.title : cleanStudentHeading(blk.title),
      subtitle: `Part ${blk.block_index} of ${blocks.length}`,
      specBadge: Array.isArray(blk.spec_refs) ? blk.spec_refs.join('-') : null,
      icon: BookOpen,
      keywords: `part ${blk.block_index} block lesson`,
      action: () => enterStudy('lessons', blk.id),
    }));
    items.push(
      {
        id: 'calm-cmd-practical',
        group: 'Chapter Study Tools',
        title: 'Virtual Lab: Ramp Lab',
        subtitle: 'Hands-on motion practical and exam grid plotting',
        specBadge: '1.5',
        icon: FlaskConical,
        keywords: 'practical ramp lab toy car light gates virtual',
        action: () => enterStudy('practicals'),
      },
      {
        id: 'calm-cmd-worksheet',
        group: 'Chapter Study Tools',
        title: 'Worksheet & Visual Notes',
        subtitle: 'PDF viewer, extracted figures, and concept search',
        specBadge: 'PDF',
        icon: FileSpreadsheet,
        keywords: 'worksheet pdf notes search',
        action: () => enterStudy('worksheets'),
      },
      {
        id: 'calm-cmd-quiz',
        group: 'Chapter Study Tools',
        title: 'Untimed Retrieval Quiz',
        subtitle: 'Mark-scheme check with guided hints',
        specBadge: 'MCQ',
        icon: CheckSquare,
        keywords: 'quiz retrieval exam questions',
        action: () => enterStudy('quiz'),
      }
    );
    return items;
  }, [blocks, isTeacherMode, enterStudy]);

  const isChapter1RampLab =
    viewMode === 'study' &&
    activeSection === 'practicals' &&
    (activeChapter?.slug === 'movement-and-position' ||
      activeChapter?.chapter_number === 1 ||
      activeChapterId === CHAPTER_1_ID);

  return (
    <div
      className="calm-themed dashboard-calm-page"
      data-calm-theme={theme}
      data-view-mode={viewMode}
      data-active-section={activeSection}
      data-teacher-mode={isTeacherMode ? 'true' : 'false'}
    >
      <a href="#calm-workspace-main" className="skip-link visually-hidden">
        Skip to study workspace
      </a>

      <CalmTopBar
        viewMode={viewMode}
        chapterTitle={chapterTitle}
        activeSection={activeSection}
        blocks={blocks}
        activeBlockId={activeBlock?.id || null}
        completedBlockIds={completedBlockIds}
        isTeacherMode={isTeacherMode}
        isChapter1RampLab={isChapter1RampLab}
        isSyllabusOpen={isSyllabusOpen}
        syllabusBtnRef={syllabusBtnRef}
        onOpenSyllabus={() => setIsSyllabusOpen(true)}
        onReturnToFocusHome={returnToFocusHome}
        onSelectSection={(sec) => enterStudy(sec)}
        onSelectBlock={(blk) => enterStudy('lessons', blk.id)}
        onOpenMethodSheet={() => setIsRampMethodSheetOpen(true)}
        onOpenCommandPalette={() => setIsCommandOpen(true)}
        isLight={isLight}
        onToggleTheme={handleToggleTheme}
      />

      <div className="calm-stage-body">
        <main id="calm-workspace-main" tabIndex={-1} className="calm-main-column">
          <div className="calm-scroll-viewport" data-calm-scroll="true">
            {viewMode === 'focus' ? (
              <ZpdFocusHome
                chapterTitle={chapterTitle}
                unitTitle={unitTitle}
                zpd={zpd}
                isLoading={isLoadingChapter}
                isTeacherMode={isTeacherMode}
                isUsingFallback={isUsingFallback}
                onStartPrimary={() => enterStudy(zpd.targetSection, zpd.primaryBlockId)}
                onOpenCommandPalette={() => setIsCommandOpen(true)}
                onSelectBlock={(blk) => enterStudy('lessons', blk.id)}
                onOpenSection={(sec) => enterStudy(sec)}
              />
            ) : (
              <div
                className={
                  activeSection === 'lessons'
                    ? 'calm-study-lessons-scope'
                    : activeSection === 'practicals'
                      ? 'calm-study-practicals-scope'
                      : 'calm-study-general-scope'
                }
              >
                <CalmStudyWorkspace
                  activeSection={activeSection}
                  activeChapterId={activeChapterId}
                  chapterTitle={chapterTitle}
                  isChapter1RampLab={isChapter1RampLab}
                  blocks={blocks}
                  activeBlock={activeBlock}
                  progressByBlockId={progressByBlockId}
                  practicalResource={practicalResource}
                  worksheetResource={worksheetResource}
                  session={session}
                  openPreviewActive={openPreviewActive}
                  isPreviewGuest={isPreviewGuest}
                  isTeacherMode={isTeacherMode}
                  isTutorOpen={isTutorOpen}
                  isRampMethodSheetOpen={isRampMethodSheetOpen}
                  onCloseRampMethodSheet={() => setIsRampMethodSheetOpen(false)}
                  showWorksheetSearch={showWorksheetSearch}
                  onToggleWorksheetSearch={() => setShowWorksheetSearch((prev) => !prev)}
                  worksheetFocus={worksheetFocus}
                  onWorksheetFocus={handleWorksheetFocus}
                  conceptCardRefs={conceptCardRefs}
                  onSelectBlock={(blk) => setActiveBlockId(blk.id)}
                  onSaveBlockProgress={handleSaveBlockProgress}
                  onLaunchPractical={() => enterStudy('practicals')}
                  onReturnToLessons={() => enterStudy('lessons')}
                  onSyncTutor={handleSyncTutor}
                  onOpenTutor={() => setIsTutorOpen(true)}
                  onToggleTutor={() => setIsTutorOpen((prev) => !prev)}
                />
              </div>
            )}
          </div>
        </main>

        <CalmTutorHost
          isOpen={isTutorOpen}
          onOpen={() => setIsTutorOpen(true)}
          onClose={() => setIsTutorOpen(false)}
          viewMode={viewMode}
          activeSection={activeSection}
          tutorWidth={tutorWidth}
          onWidthChange={setTutorWidth}
          tutorContextUi={tutorContextUi}
          onClearFocus={handleClearFocus}
          tutorStatusLabel={tutorStatusLabel}
          onStatusLabelChange={setTutorStatusLabel}
          activeChapterId={activeChapterId}
          lessonId={lesson?.id || null}
          blockId={activeBlock?.id || null}
          resourceId={worksheetResource?.id || null}
          worksheetFocus={worksheetFocus}
          interactiveState={interactiveState}
          suggestedPrompt={suggestedPrompt}
          onClearSuggestedPrompt={() => setSuggestedPrompt(null)}
          currentUser={currentUser}
          isPreviewGuest={isPreviewGuest}
          isTeacherMode={isTeacherMode}
          onSwitchSection={(sec) => enterStudy(sec)}
        />
      </div>

      <CalmSyllabusDrawer
        isOpen={isSyllabusOpen}
        onClose={() => setIsSyllabusOpen(false)}
        triggerRef={syllabusBtnRef}
        viewMode={viewMode}
        activeSection={activeSection}
        onSelectSection={(sec) => enterStudy(sec)}
        groups={syllabusGroups}
        activeChapterId={activeChapterId}
        onSelectChapter={(item) => {
          setActiveChapterId(item.id);
          setShowWorksheetSearch(false);
          setWorksheetFocus(null);
          setInteractiveState(null);
          setTutorContextUi(null);
          setSuggestedPrompt(null);
          conceptCardRefs.current = {};
          enterStudy('lessons');
        }}
        onOpenFocusHome={returnToFocusHome}
        progress={progressSummary}
        isLoading={isLoadingSyllabus}
        user={currentUser}
        isPreviewGuest={isPreviewGuest}
        isTeacherMode={isTeacherMode}
        onToggleTeacherMode={
          canToggleTeacherMode ? () => setTeacherModePref((prev) => !prev) : undefined
        }
        isTripleScience={isTripleScience}
        onToggleTripleScience={() => setIsTripleScience((prev) => !prev)}
        onSignOut={handleSignOut}
      />

      <div className="dashboard-calm-reused-surface">
        <CommandPalette
          isOpen={isCommandOpen}
          onClose={() => setIsCommandOpen(false)}
          items={commandItems}
          onSelect={(item) => item.action?.()}
          user={currentUser}
          isTeacherMode={isTeacherMode}
          footerLabel={chapterTitle}
        />
      </div>
    </div>
  );
}
