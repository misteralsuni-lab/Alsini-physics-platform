import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { BookOpen, CheckSquare, FileSpreadsheet, FlaskConical } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { CommandPalette, ResizableTutorDock } from '../../components/studio';
import { TutorChatPanel } from '../../components/InteractiveTutor';
import CalmTopBar from '../../components/dev/CalmTopBar';
import ZpdFocusHome from '../../components/dev/ZpdFocusHome';
import CalmSyllabusDrawer from '../../components/dev/CalmSyllabusDrawer';
import CalmStudyTabs from '../../components/dev/CalmStudyTabs';
import CalmStudyWorkspace from '../../components/dev/CalmStudyWorkspace';
import { cleanStudentHeading } from '../../lib/studentModeText';
import {
  canUseTeacherDevMode,
  isOpenPreviewMode,
  isPreviewGuestSession,
  resolveTeacherDevMode,
} from '../../lib/authHelpers';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  resolveInitialTheme,
  toggleThemeValue,
} from '../../lib/theme';
import {
  CALM_TUTOR_WIDTH_STORAGE_KEY,
  CHAPTER_1_ID,
  buildCalmSyllabusGroups,
  computeZpdFocusState,
  getCalmDashboardTitle,
} from '../../lib/zpdFocusLogic';
import { useCalmChapterData } from '../../lib/useCalmChapterData';
import './dashboardCalm.css';

const VALID_SECTIONS = new Set(['lessons', 'practicals', 'worksheets', 'quiz']);

function readInitialTutorWidth() {
  if (typeof window === 'undefined') return 380;
  try {
    const parsed = Number(window.localStorage.getItem(CALM_TUTOR_WIDTH_STORAGE_KEY));
    if (!Number.isFinite(parsed) || parsed <= 0) return 380;
    return Math.min(560, Math.max(300, Math.round(parsed)));
  } catch {
    return 380;
  }
}

export default function DashboardCalmPreview({ session = null, isOpenPreview = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentUser = session?.user || null;
  const openPreviewActive = isOpenPreview || isOpenPreviewMode();
  const isPreviewGuest = isPreviewGuestSession(session, openPreviewActive || !session);
  const canToggleTeacherMode = canUseTeacherDevMode(currentUser, import.meta.env.DEV);

  // Shared CSP-safe Dark/Light theme layer (09b876b)
  const [theme, setTheme] = useState(() => resolveInitialTheme());
  const isLight = theme === 'light';

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => applyTheme(toggleThemeValue(prev)));
  }, []);

  useEffect(() => {
    applyTheme(theme, { persist: false });
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleStorage = (event) => {
      if (event.key === null || event.key === THEME_STORAGE_KEY) {
        setTheme(resolveInitialTheme());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // View state: 'focus' (D2 ZPD Home) vs 'study' (Active Study Shell)
  const initialMode = searchParams.get('mode') === 'study' ? 'study' : 'focus';
  const rawSection = searchParams.get('section') || 'lessons';
  const initialSection = VALID_SECTIONS.has(rawSection) ? rawSection : 'lessons';

  const [viewMode, setViewMode] = useState(initialMode);
  const [activeSection, setActiveSection] = useState(initialSection);
  const [activeChapterId, setActiveChapterId] = useState(CHAPTER_1_ID);

  // Calm chrome defaults: Syllabus Drawer & AI Tutor start collapsed for full reading focus
  const [isSyllabusOpen, setIsSyllabusOpen] = useState(false);
  const [isTutorOpen, setIsTutorOpen] = useState(false);
  const [tutorWidth, setTutorWidth] = useState(readInitialTutorWidth);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isRampMethodSheetOpen, setIsRampMethodSheetOpen] = useState(false);
  const [teacherModePref, setTeacherModePref] = useState(false);
  const isTeacherMode = resolveTeacherDevMode(currentUser, import.meta.env.DEV, teacherModePref);
  const [isTripleScience, setIsTripleScience] = useState(true);
  const [tutorStatusLabel, setTutorStatusLabel] = useState(null);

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
        title: 'Interactive Ramp Lab',
        subtitle: 'Hands-on motion practical and exam grid plotting',
        specBadge: '1.5',
        icon: FlaskConical,
        keywords: 'practical ramp lab toy car light gates',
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
    >
      <a href="#calm-workspace-main" className="skip-link visually-hidden">
        Skip to study workspace
      </a>

      <CalmTopBar
        viewMode={viewMode}
        chapterTitle={chapterTitle}
        isChapter1RampLab={isChapter1RampLab}
        isSyllabusOpen={isSyllabusOpen}
        syllabusBtnRef={syllabusBtnRef}
        onOpenSyllabus={() => setIsSyllabusOpen(true)}
        onReturnToFocusHome={returnToFocusHome}
        onOpenMethodSheet={() => setIsRampMethodSheetOpen(true)}
        onOpenCommandPalette={() => setIsCommandOpen(true)}
        isPreviewGuest={isPreviewGuest}
        isLight={isLight}
        onToggleTheme={handleToggleTheme}
        isTutorOpen={isTutorOpen}
        onToggleTutor={() => setIsTutorOpen((prev) => !prev)}
      />

      <div className="calm-stage-body">
        <main id="calm-workspace-main" className="calm-main-column">
          {viewMode === 'study' && (
            <CalmStudyTabs
              blocks={blocks}
              activeSection={activeSection}
              activeBlockId={activeBlock?.id || null}
              completedBlockIds={completedBlockIds}
              onSelectBlock={(blk) => enterStudy('lessons', blk.id)}
              onSelectSection={(sec) => enterStudy(sec)}
              isTeacherMode={isTeacherMode}
            />
          )}

          <div className="calm-scroll-viewport">
            {viewMode === 'focus' ? (
              <ZpdFocusHome
                chapterTitle={chapterTitle}
                unitTitle={unitTitle}
                zpd={zpd}
                isLoading={isLoadingChapter}
                isTeacherMode={isTeacherMode}
                isUsingFallback={isUsingFallback}
                onStartPrimary={() => enterStudy(zpd.targetSection, zpd.primaryBlockId)}
                onSelectBlock={(blk) => enterStudy('lessons', blk.id)}
                onOpenSection={(sec) => enterStudy(sec)}
                onOpenTutor={() => setIsTutorOpen(true)}
              />
            ) : (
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
            )}
          </div>
        </main>

        {isTutorOpen && (
          <div className="calm-tutor-wrapper dashboard-calm-reused-surface">
            <ResizableTutorDock
              isOpen={isTutorOpen}
              onToggle={() => setIsTutorOpen(false)}
              width={tutorWidth}
              onWidthChange={setTutorWidth}
              storageKey={CALM_TUTOR_WIDTH_STORAGE_KEY}
              focusedContext={tutorContextUi}
              onClearFocus={tutorContextUi ? handleClearFocus : undefined}
              isTeacherMode={isTeacherMode}
              statusLabel={tutorStatusLabel}
            >
              <TutorChatPanel
                chapterId={activeChapterId}
                lessonId={lesson?.id || null}
                blockId={activeBlock?.id || null}
                resourceId={worksheetResource?.id || null}
                focus={worksheetFocus}
                interactiveState={interactiveState}
                suggestedPrompt={suggestedPrompt}
                onClearSuggestedPrompt={() => setSuggestedPrompt(null)}
                user={currentUser}
                isPreviewGuest={isPreviewGuest}
                isTeacherMode={isTeacherMode}
                onSwitchSection={(sec) => enterStudy(sec)}
                onLoadingChange={(loading, phase) => {
                  if (!loading) setTutorStatusLabel(null);
                  else if (phase === 'waking') setTutorStatusLabel('Waking...');
                  else if (phase === 'retrying') setTutorStatusLabel('Retrying...');
                  else setTutorStatusLabel('Thinking...');
                }}
              />
            </ResizableTutorDock>
          </div>
        )}
      </div>

      <CalmSyllabusDrawer
        isOpen={isSyllabusOpen}
        onClose={() => setIsSyllabusOpen(false)}
        triggerRef={syllabusBtnRef}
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
