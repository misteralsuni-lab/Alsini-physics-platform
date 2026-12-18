import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  BookOpen,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  CheckSquare,
  Settings,
  Search,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import {
  StudioShell,
  IconRail,
  InnerSideMenu,
  StudioTopBar,
  ResizableTutorDock,
  CommandPalette,
  ChapterTopStepper,
  StudioSettingsPanel,
} from './studio';
import LearningBlockPlayer from './lesson/LearningBlockPlayer';
import PracticalGuideView from './lesson/PracticalGuideView';
const RampLabPrototype = lazy(() => import('./practical/RampLabPrototype'));
import HybridDocumentViewer from './HybridDocumentViewer';
import SearchPanel from './SearchPanel';
import QuizEngine from './QuizEngine';
import { TutorChatPanel } from './InteractiveTutor';
import { cleanStudentHeading } from '../lib/studentModeText';
import {
  canUseTeacherDevMode,
  isPreviewGuestSession,
  readPreviewBlockProgress,
  resolveTeacherDevMode,
  writePreviewBlockProgress,
} from '../lib/authHelpers';

const CHAPTER_1_UNIT_ID = '2cf312d3-0f4b-4339-84f3-97b10b2907ea';
const CHAPTER_1_ID = 'b95f8fac-355e-4037-bc1f-2d3b2bf77140';
const TUTOR_WIDTH_STORAGE_KEY = 'eduvle.studio.tutorDockWidth';
const VIEW_MODE_STORAGE_KEY = 'eduvle.studio.viewMode';

const RAIL_ITEMS = [
  { id: 'lessons', label: 'Lessons', icon: BookOpen, shortcut: '1' },
  { id: 'worksheets', label: 'Worksheets', icon: FileSpreadsheet, shortcut: '2' },
  { id: 'practicals', label: 'Practicals', icon: FlaskConical, shortcut: '3' },
  { id: 'quiz', label: 'Quiz', icon: CheckSquare, shortcut: '4' },
];

const RAIL_FOOTER_ITEMS = [{ id: 'settings', label: 'Settings', icon: Settings }];

function readInitialTeacherMode(canAccess) {
  if (!canAccess || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'teacher';
  } catch {
    return false;
  }
}

function readInitialTutorWidth() {
  if (typeof window === 'undefined') return 380;
  try {
    const raw = window.localStorage.getItem(TUTOR_WIDTH_STORAGE_KEY);
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return 380;
    return Math.min(560, Math.max(300, Math.round(parsed)));
  } catch {
    return 380;
  }
}

function deriveSafeInitials(session, isPreviewGuest = false) {
  if (isPreviewGuest) return 'PR';
  const email = session?.user?.email;
  if (typeof email !== 'string' || !email.trim()) return 'ST';
  const local = email.split('@')[0].replace(/[^A-Za-z0-9]/g, '');
  if (local.length >= 2) return local.slice(0, 2).toUpperCase();
  if (local.length === 1) return `${local.toUpperCase()}S`;
  return 'ST';
}

function stripSpecParens(text) {
  return cleanStudentHeading(text);
}

export const DashboardHome = ({ onOpenChapter1, totalChapters = 0 }) => (
  <div className="max-w-[780px] mx-auto px-6 py-10 space-y-6">
    <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-6 sm:p-8 space-y-4">
      <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 text-[#00D4AA] font-studio-mono text-[11px] uppercase tracking-[0.07em]">
        <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
        <span>Physics Learning Studio</span>
      </div>
      <h1 className="font-studio-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F5F5F5]">
        Welcome to your Dashboard
      </h1>
      <p className="text-[15px] text-[#9CA3AF] leading-relaxed max-w-2xl">
        Select a unit from the sidebar to begin your revision journey, or jump straight into Chapter 1 to explore interactive motion graphs, step-by-step modelling, and your AI Physics Tutor.
      </p>

      {onOpenChapter1 && (
        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenChapter1}
            className="h-9 px-4 rounded-md bg-[#00D4AA] hover:bg-[#00B894] text-[#050505] text-xs font-semibold tracking-wide flex items-center gap-2 transition-colors duration-150"
          >
            <span>Open Movement and Position</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          {totalChapters > 0 && (
            <span className="font-studio-mono text-[11.5px] text-[#6B7280]">
              {totalChapters} chapters available in syllabus
            </span>
          )}
        </div>
      )}
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="p-4 rounded-lg bg-[#0D0D0D] border border-[#1F1F1F] space-y-1.5">
        <div className="font-studio-display text-[14px] font-medium text-[#F5F5F5]">
          Interactive Lessons
        </div>
        <p className="text-[13px] text-[#9CA3AF] leading-relaxed">
          Visual concept demos, touchable distance-time &amp; velocity-time graphs, and guided examples.
        </p>
      </div>
      <div className="p-4 rounded-lg bg-[#0D0D0D] border border-[#1F1F1F] space-y-1.5">
        <div className="font-studio-display text-[14px] font-medium text-[#F5F5F5]">
          Live AI Tutor Dock
        </div>
        <p className="text-[13px] text-[#9CA3AF] leading-relaxed">
          Tap any graph point, caliper, or question to share live context directly with your Socratic tutor.
        </p>
      </div>
      <div className="p-4 rounded-lg bg-[#0D0D0D] border border-[#1F1F1F] space-y-1.5">
        <div className="font-studio-display text-[14px] font-medium text-[#F5F5F5]">
          Calm Self-Checks
        </div>
        <p className="text-[13px] text-[#9CA3AF] leading-relaxed">
          Untimed retrieval checks with gentle hints and quiet progress tracking: no timers or streaks.
        </p>
      </div>
    </div>
  </div>
);

const VLEDashboard = ({ session, isOpenPreview = false }) => {
  const { unitId, chapterId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = session?.user || null;
  const isPreviewGuest = isPreviewGuestSession(session, isOpenPreview);
  const canToggleTeacherMode = canUseTeacherDevMode(currentUser, import.meta.env.DEV);

  // Shell UI states
  const [activeSection, setActiveSection] = useState(() => {
    const requested = location.state?.section;
    return ['lessons', 'worksheets', 'practicals', 'quiz', 'settings'].includes(requested)
      ? requested
      : 'lessons';
  });
  const [isSideMenuOpen, setIsSideMenuOpen] = useState(true);
  const [isTutorOpen, setIsTutorOpen] = useState(true);
  const [tutorWidth, setTutorWidth] = useState(readInitialTutorWidth);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isRampMethodSheetOpen, setIsRampMethodSheetOpen] = useState(false);
  const [teacherModePreference, setTeacherModePreference] = useState(() =>
    readInitialTeacherMode(canToggleTeacherMode)
  );
  const isTeacherMode = resolveTeacherDevMode(currentUser, import.meta.env.DEV, teacherModePreference);
  const [isTripleScience, setIsTripleScience] = useState(true);
  const [tutorStatusLabel, setTutorStatusLabel] = useState(null);

  // Syllabus data (Units & Chapters only)
  const [units, setUnits] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [isLoadingSyllabus, setIsLoadingSyllabus] = useState(true);

  // Chapter-scoped learning data
  const [lesson, setLesson] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [activeBlockId, setActiveBlockId] = useState(null);
  const [progressByBlockId, setProgressByBlockId] = useState({});
  const [practicalResource, setPracticalResource] = useState(null);
  const [worksheetResource, setWorksheetResource] = useState(null);
  const [isLoadingChapter, setIsLoadingChapter] = useState(false);

  // Worksheet Search + Bidirectional Focus / Interactive Telemetry
  const [showWorksheetSearch, setShowWorksheetSearch] = useState(false);
  const [worksheetFocus, setWorksheetFocus] = useState(null);
  const [interactiveState, setInteractiveState] = useState(null);
  const [tutorContextUi, setTutorContextUi] = useState(null);
  const [suggestedPrompt, setSuggestedPrompt] = useState(null);

  const conceptCardRefs = useRef({});
  const chapterAbortRef = useRef(null);

  // Scrub any stale or manually edited Teacher/Dev Mode preference for student accounts
  useEffect(() => {
    if (canToggleTeacherMode || typeof window === 'undefined') return;
    try {
      if (window.localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'teacher') {
        window.localStorage.removeItem(VIEW_MODE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failure
    }
  }, [canToggleTeacherMode]);

  const toggleTeacherMode = useCallback(() => {
    if (!canToggleTeacherMode) return;
    setTeacherModePreference((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, next ? 'teacher' : 'student');
      } catch {
        // Ignore storage write failure
      }
      return next;
    });
  }, [canToggleTeacherMode]);

  const handleSignOut = useCallback(async () => {
    if (isPreviewGuest) {
      navigate('/auth');
      return;
    }
    try {
      try {
        window.localStorage.removeItem(VIEW_MODE_STORAGE_KEY);
      } catch { /* ignore */ }
      await supabase.auth.signOut();
    } finally {
      window.location.assign('/auth');
    }
  }, [isPreviewGuest, navigate]);

  // 1. Fetch Syllabus (Units & Chapters) once on mount
  useEffect(() => {
    let cancelled = false;
    const fetchSyllabus = async () => {
      setIsLoadingSyllabus(true);
      try {
        const [{ data: unitsData, error: unitsErr }, { data: chaptersData, error: chapErr }] =
          await Promise.all([
            supabase.from('units').select('*').order('created_at', { ascending: true }),
            supabase
              .from('chapters')
              .select('*, specification_points(id, is_physics_only)')
              .order('created_at', { ascending: true }),
          ]);

        if (cancelled) return;
        if (unitsErr) throw unitsErr;
        if (chapErr) throw chapErr;

        setUnits(unitsData || []);
        setChapters(chaptersData || []);
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load syllabus:', err?.message || 'unknown');
        }
      } finally {
        if (!cancelled) setIsLoadingSyllabus(false);
      }
    };

    fetchSyllabus();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Complete Chapter-Change Reset + Fetch Chapter Lesson, Blocks, Progress, Practical & Worksheet
  useEffect(() => {
    if (chapterAbortRef.current) {
      chapterAbortRef.current.abort();
      chapterAbortRef.current = null;
    }

    // Clear ALL chapter-scoped state immediately so nothing bleeds across chapters.
    setLesson(null);
    setBlocks([]);
    setActiveBlockId(null);
    setProgressByBlockId({});
    setPracticalResource(null);
    setWorksheetResource(null);
    setShowWorksheetSearch(false);
    setWorksheetFocus(null);
    setInteractiveState(null);
    setTutorContextUi(null);
    setSuggestedPrompt(null);
    conceptCardRefs.current = {};

    if (!chapterId) {
      setIsLoadingChapter(false);
      return;
    }

    const controller = new AbortController();
    chapterAbortRef.current = controller;
    setIsLoadingChapter(true);

    const loadChapterData = async () => {
      try {
        // Fetch lessons, learning blocks, chapter resources, spec points, and student progress in parallel
        const [lessonsRes, blocksRes, chapterResourcesRes, specPointsRes, progressRes] =
          await Promise.all([
            supabase
              .from('lessons')
              .select('*')
              .eq('chapter_id', chapterId)
              .eq('is_published', true)
              .order('created_at', { ascending: true })
              .limit(1)
              .abortSignal(controller.signal),
            supabase
              .from('learning_blocks')
              .select('*')
              .eq('chapter_id', chapterId)
              .order('block_index', { ascending: true })
              .abortSignal(controller.signal),
            supabase
              .from('resources')
              .select('*')
              .eq('chapter_id', chapterId)
              .abortSignal(controller.signal),
            supabase
              .from('specification_points')
              .select('id')
              .eq('chapter_id', chapterId)
              .order('created_at', { ascending: true })
              .limit(1)
              .abortSignal(controller.signal),
            isPreviewGuest
              ? Promise.resolve({ data: [] })
              : supabase.from('student_block_progress').select('*').eq('chapter_id', chapterId).abortSignal(controller.signal),
          ]);

        if (controller.signal.aborted) return;

        const loadedLesson = lessonsRes.data?.[0] || null;
        const loadedBlocks = blocksRes.data || [];
        setLesson(loadedLesson);
        setBlocks(loadedBlocks);
        if (loadedBlocks.length > 0) {
          setActiveBlockId(loadedBlocks[0].id);
        }

        const progressMap = isPreviewGuest ? readPreviewBlockProgress(chapterId) : {};
        for (const row of progressRes.data || []) {
          progressMap[row.block_id] = row;
        }
        setProgressByBlockId(progressMap);

        const chapterResources = chapterResourcesRes.data || [];
        const practical =
          chapterResources.find((r) => r.resource_type === 'practical') || null;
        setPracticalResource(practical);

        // Resolve rich worksheet resource (via chapter_id first, then fallback to first spec point)
        const isRichWorksheet = (r) => {
          if (r.resource_type && r.resource_type !== 'worksheet') return false;
          const c = r.content;
          if (!c || typeof c !== 'object') return false;
          return Boolean(
            c.formulae ||
              c.key_concepts ||
              c.common_mistakes ||
              Object.keys(c).some((k) => /^[0-9]+$/.test(k))
          );
        };

        let resolvedWorksheet =
          chapterResources.find(isRichWorksheet) ||
          chapterResources.find((r) => !r.resource_type || r.resource_type === 'worksheet') ||
          null;

        if (!resolvedWorksheet && specPointsRes.data?.[0]?.id) {
          const spId = specPointsRes.data[0].id;
          const { data: legacyRes } = await supabase
            .from('resources')
            .select('*')
            .eq('specification_point_id', spId)
            .abortSignal(controller.signal);

          if (!controller.signal.aborted && legacyRes?.length > 0) {
            resolvedWorksheet = legacyRes.find(isRichWorksheet) || legacyRes[0];
          }
        }

        if (!controller.signal.aborted) {
          setWorksheetResource(resolvedWorksheet);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error('Failed to load chapter data:', err?.message || 'unknown');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingChapter(false);
        }
      }
    };

    loadChapterData();
    return () => {
      controller.abort();
    };
  }, [chapterId, isPreviewGuest]);

  // Scroll to concept card when Worksheet search focus updates
  useEffect(() => {
    if (worksheetFocus?.concept && conceptCardRefs.current[worksheetFocus.concept]) {
      conceptCardRefs.current[worksheetFocus.concept].scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [worksheetFocus]);

  // Persist block self-check / completion / reflection into RLS owner-scoped `student_block_progress`
  const handleSaveBlockProgress = useCallback(
    async (block, patch) => {
      const userId = session?.user?.id || (isPreviewGuest ? 'preview-guest' : null);
      if (!userId || !chapterId || !lesson?.id || !block?.id) return;

      const existing = progressByBlockId[block.id] || {};
      const nextRow = {
        student_id: userId,
        chapter_id: chapterId,
        lesson_id: lesson.id,
        block_id: block.id,
        status: patch.status || existing.status || 'in_progress',
        is_completed: Boolean(patch.is_completed ?? existing.is_completed),
        completed_at:
          patch.is_completed && !existing.completed_at
            ? new Date().toISOString()
            : existing.completed_at || null,
        xp_awarded:
          typeof patch.xp_awarded === 'number'
            ? patch.xp_awarded
            : existing.xp_awarded || 0,
        self_check_score:
          patch.self_check_score !== undefined
            ? patch.self_check_score
            : existing.self_check_score ?? null,
        self_check_attempts:
          patch.self_check_attempts !== undefined
            ? patch.self_check_attempts
            : existing.self_check_attempts || 0,
        self_check_results:
          patch.self_check_results !== undefined
            ? patch.self_check_results
            : existing.self_check_results || {},
        remediation_triggered:
          patch.remediation_triggered !== undefined
            ? Boolean(patch.remediation_triggered)
            : Boolean(existing.remediation_triggered),
        reflection_text:
          patch.reflection_text !== undefined
            ? patch.reflection_text
            : existing.reflection_text ?? null,
      };

      // Optimistic quiet UI update (Open Preview persists in localStorage only; zero DB writes)
      setProgressByBlockId((prev) => {
        const nextMap = { ...prev, [block.id]: nextRow };
        if (isPreviewGuest) writePreviewBlockProgress(chapterId, nextMap);
        return nextMap;
      });
      if (isPreviewGuest) return;

      try {
        const { data, error } = await supabase
          .from('student_block_progress')
          .upsert(nextRow, { onConflict: 'student_id,block_id' })
          .select()
          .single();

        if (error) throw error;
        if (data) setProgressByBlockId((prev) => ({ ...prev, [block.id]: data }));
      } catch (err) {
        console.error('Failed to save block progress:', err?.message || 'unknown');
      }
    },
    [session?.user?.id, isPreviewGuest, chapterId, lesson?.id, progressByBlockId]
  );

  // Sync interactive graph / worked example / self-check telemetry directly into Tutor dock
  const handleSyncTutor = useCallback((telemetry, uiContext) => {
    setWorksheetFocus(null);
    setInteractiveState(telemetry || null);
    setTutorContextUi(uiContext || null);
    if (uiContext?.suggestedPrompt) {
      setSuggestedPrompt(uiContext.suggestedPrompt);
    }
    setIsTutorOpen(true);
  }, []);

  // Sync Worksheet PDF asset / concept click into Tutor dock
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

  // Derived curriculum & progress summaries
  const activeUnit = useMemo(() => units.find((u) => u.id === unitId) || null, [units, unitId]);
  const activeChapter = useMemo(() => chapters.find((c) => c.id === chapterId) || null, [chapters, chapterId]);
  const activeBlock = useMemo(() => blocks.find((b) => b.id === activeBlockId) || blocks[0] || null, [blocks, activeBlockId]);
  const completedBlockIds = useMemo(
    () => Object.values(progressByBlockId).filter((r) => r?.is_completed).map((r) => r.block_id),
    [progressByBlockId]
  );
  const totalXp = useMemo(
    () => Object.values(progressByBlockId).reduce((sum, r) => sum + (Number(r?.xp_awarded) || 0), 0),
    [progressByBlockId]
  );

  const progressSummary = useMemo(() => {
    if (!chapterId || blocks.length === 0) return null;
    const specRange =
      Array.isArray(lesson?.spec_refs) && lesson.spec_refs.length >= 2
        ? `${lesson.spec_refs[0]}–${lesson.spec_refs[lesson.spec_refs.length - 1]}`
        : null;
    return {
      completedBlocks: completedBlockIds.length,
      totalBlocks: blocks.length,
      specRange,
      totalXp,
    };
  }, [chapterId, blocks.length, completedBlockIds.length, lesson?.spec_refs, totalXp]);

  // Units & Chapters ONLY in retractable left syllabus menu
  const syllabusGroups = useMemo(() => {
    return units.map((u) => {
      const unitChapters = chapters
        .filter((c) => c.unit_id === u.id)
        .filter((c) => {
          if (isTripleScience) return true;
          const sps = c.specification_points || [];
          if (sps.length === 0) return true;
          return sps.some((sp) => !sp.is_physics_only);
        });

      return {
        id: u.id,
        label: u.title,
        items: unitChapters.map((ch) => ({
          id: ch.id,
          unitId: u.id,
          label: ch.title,
        })),
      };
    });
  }, [units, chapters, isTripleScience]);

  const handleSelectSyllabusChapter = useCallback(
    (item) => {
      if (activeSection === 'settings') {
        setActiveSection('lessons');
      }
      navigate(`/dashboard/unit/${item.unitId}/chapter/${item.id}`);
    },
    [navigate, activeSection]
  );

  const handleSelectRailSection = useCallback(
    (sectionId) => {
      setActiveSection(sectionId);
      if (sectionId !== 'settings' && !chapterId) {
        navigate(`/dashboard/unit/${CHAPTER_1_UNIT_ID}/chapter/${CHAPTER_1_ID}`);
      }
    },
    [chapterId, navigate]
  );

  const breadcrumbs = useMemo(() => {
    if (activeSection === 'settings') {
      return [{ label: 'Studio' }, { label: 'Settings', active: true }];
    }
    if (!activeChapter) {
      return [{ label: 'Physics Studio' }, { label: 'Dashboard', active: true }];
    }
    const items = [];
    if (activeUnit) items.push({ label: activeUnit.title });
    items.push({ label: activeChapter.title, active: activeSection !== 'lessons' || !activeBlock });
    if (activeSection === 'lessons' && activeBlock) {
      items.push({
        label: isTeacherMode ? activeBlock.title : stripSpecParens(activeBlock.title),
        active: true,
      });
    } else if (activeSection !== 'lessons') {
      const map = {
        worksheets: 'Worksheet',
        practicals: 'Practical',
        quiz: 'Quiz',
      };
      items.push({ label: map[activeSection] || 'Workspace', active: true });
    }
    return items;
  }, [activeSection, activeUnit, activeChapter, activeBlock, isTeacherMode]);

  // Quick-Jump Command Palette items (Chapters + active Learning Blocks + Chapter Surfaces)
  const commandItems = useMemo(() => {
    const items = [];

    if (chapterId && blocks.length > 0) {
      blocks.forEach((blk) => {
        items.push({
          id: `cmd-blk-${blk.id}`,
          group: 'Current Chapter Blocks',
          title: isTeacherMode ? blk.title : stripSpecParens(blk.title),
          subtitle: `Part ${blk.block_index} of ${blocks.length}`,
          specBadge: Array.isArray(blk.spec_refs) ? blk.spec_refs.join('–') : null,
          icon: BookOpen,
          keywords: `block ${blk.block_index} lesson`,
          action: () => {
            setActiveSection('lessons');
            setActiveBlockId(blk.id);
          },
        });
      });

      items.push(
        {
          id: 'cmd-practical',
          group: 'Chapter Surfaces',
          title: 'Practical Guide',
          subtitle: 'Experimental method and accuracy checklist',
          specBadge: '1.5',
          icon: FlaskConical,
          keywords: 'practical ramp toy car stopwatch light gates motion timer simulation',
          action: () => setActiveSection('practicals'),
        },
        {
          id: 'cmd-worksheet',
          group: 'Chapter Surfaces',
          title: 'Worksheet & Knowledge Viewer',
          subtitle: 'Original PDF, extracted graphs, and concept search',
          specBadge: 'PDF',
          icon: FileSpreadsheet,
          keywords: 'worksheet pdf calculations search',
          action: () => setActiveSection('worksheets'),
        },
        {
          id: 'cmd-quiz',
          group: 'Chapter Surfaces',
          title: 'Chapter Quiz',
          subtitle: 'Exam-style graded retrieval check',
          specBadge: 'MCQ',
          icon: CheckSquare,
          keywords: 'quiz exam questions',
          action: () => setActiveSection('quiz'),
        }
      );
    }

    units.forEach((u) => {
      chapters
        .filter((c) => c.unit_id === u.id)
        .forEach((ch) => {
          items.push({
            id: `cmd-ch-${ch.id}`,
            group: u.title,
            title: ch.title,
            subtitle: 'Open chapter workspace',
            icon: BookOpen,
            keywords: `${u.title} ${ch.title}`,
            action: () => {
              setActiveSection('lessons');
              navigate(`/dashboard/unit/${u.id}/chapter/${ch.id}`);
            },
          });
        });
    });

    if (canToggleTeacherMode) {
      items.push({
        id: 'cmd-settings',
        group: 'Preferences',
        teacherOnly: true,
        title: isTeacherMode ? 'Switch to Student Mode' : 'Switch to Teacher / Dev Mode',
        subtitle: isTeacherMode
          ? 'Hide specification codes and citation IDs'
          : 'Reveal specification codes and RAG citation provenance',
        icon: Settings,
        keywords: 'settings mode student teacher dev',
        action: () => toggleTeacherMode(),
      });
    }

    return items;
  }, [chapterId, blocks, units, chapters, canToggleTeacherMode, isTeacherMode, navigate, toggleTeacherMode]);

  const activeSpecBadge = useMemo(() => {
    if (!isTeacherMode || !chapterId) return null;
    if (activeSection === 'lessons' && activeBlock?.spec_refs?.length) {
      return `Spec ${activeBlock.spec_refs.join('–')}`;
    }
    if (lesson?.spec_refs?.length >= 2) {
      return `Spec ${lesson.spec_refs[0]}–${lesson.spec_refs[lesson.spec_refs.length - 1]}`;
    }
    return null;
  }, [isTeacherMode, chapterId, activeSection, activeBlock, lesson]);

  const userInitials = useMemo(() => deriveSafeInitials(session, isPreviewGuest), [session, isPreviewGuest]);
  const isChapter1RampLab =
    activeSection === 'practicals' &&
    (activeChapter?.slug === 'movement-and-position' || activeChapter?.chapter_number === 1 || chapterId === CHAPTER_1_ID);

  return (
    <StudioShell
      onOpenCommandPalette={() => setIsCommandOpen(true)}
      onToggleTutor={() => setIsTutorOpen((prev) => !prev)}
      topBar={
        <StudioTopBar
          breadcrumbs={breadcrumbs}
          specBadge={activeSpecBadge}
          showSidebarToggle
          isSideMenuOpen={isSideMenuOpen}
          onToggleSideMenu={() => setIsSideMenuOpen((prev) => !prev)}
          centerSlot={
            isChapter1RampLab ? (
              <button type="button" id="open-method-sheet-btn" onClick={() => setIsRampMethodSheetOpen(true)} className="h-7 px-3 rounded-md bg-[#0D0D0D] border border-white/[0.12] hover:border-[#00D4AA]/55 hover:bg-[#141414] text-xs font-medium text-[#E5E7EB] hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60">
                <FileText className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                <span>Method Sheet</span>
              </button>
            ) : null
          }
          onOpenCommandPalette={isChapter1RampLab ? undefined : () => setIsCommandOpen(true)}
          progressSummary={progressSummary}
          isTutorOpen={isTutorOpen}
          onToggleTutor={() => setIsTutorOpen((prev) => !prev)}
          user={currentUser}
          isPreviewGuest={isPreviewGuest}
          isTeacherMode={isTeacherMode}
          onToggleTeacherMode={canToggleTeacherMode ? toggleTeacherMode : undefined}
        />
      }
      iconRail={
        <IconRail
          items={RAIL_ITEMS}
          footerItems={RAIL_FOOTER_ITEMS}
          activeId={activeSection}
          onSelect={handleSelectRailSection}
          userInitials={userInitials}
          onBrandClick={() => {
            setActiveSection('lessons');
            navigate('/dashboard');
          }}
        />
      }
      sideMenu={
        <InnerSideMenu
          mode="syllabus"
          isOpen={isSideMenuOpen}
          onToggle={() => setIsSideMenuOpen((prev) => !prev)}
          unitLabel="PHYSICS SYLLABUS"
          chapterTitle="Units & Chapters"
          groups={syllabusGroups}
          activeItemId={chapterId || null}
          onSelectItem={handleSelectSyllabusChapter}
          progress={progressSummary}
          isTeacherMode={isTeacherMode}
          isLoading={isLoadingSyllabus}
          isPreviewGuest={isPreviewGuest}
          onSignOut={handleSignOut}
        />
      }
      topStepper={
        chapterId &&
        activeSection !== 'settings' &&
        !(
          activeSection === 'practicals' &&
          (activeChapter?.slug === 'movement-and-position' ||
            activeChapter?.chapter_number === 1 ||
            chapterId === CHAPTER_1_ID)
        ) ? (
          <ChapterTopStepper
            chapterTitle={activeChapter?.title || lesson?.title || 'Chapter Workspace'}
            blocks={blocks.map((b) => ({
              ...b,
              shortTitle: isTeacherMode ? b.title : stripSpecParens(b.title),
            }))}
            activeSection={activeSection}
            activeBlockId={activeBlock?.id || null}
            completedBlockIds={completedBlockIds}
            onSelectBlock={(blk) => {
              setActiveSection('lessons');
              setActiveBlockId(blk.id);
            }}
            onSelectSection={(sec) => setActiveSection(sec)}
            isTeacherMode={isTeacherMode}
            progressSummary={progressSummary}
          />
        ) : null
      }
      tutorDock={
        <ResizableTutorDock
          isOpen={isTutorOpen}
          onToggle={() => setIsTutorOpen((prev) => !prev)}
          width={tutorWidth}
          onWidthChange={setTutorWidth}
          storageKey={TUTOR_WIDTH_STORAGE_KEY}
          focusedContext={tutorContextUi}
          onClearFocus={tutorContextUi ? handleClearFocus : undefined}
          isTeacherMode={isTeacherMode}
          statusLabel={tutorStatusLabel}
        >
          <TutorChatPanel
            chapterId={chapterId || null}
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
            onSwitchSection={(sec) => setActiveSection(sec)}
            onLoadingChange={(loading, phase) => {
              if (!loading) setTutorStatusLabel(null);
              else if (phase === 'waking') setTutorStatusLabel('Waking…');
              else if (phase === 'retrying') setTutorStatusLabel('Retrying…');
              else setTutorStatusLabel('Thinking…');
            }}
          />
        </ResizableTutorDock>
      }
      overlaySlot={
        <CommandPalette
          isOpen={isCommandOpen}
          onClose={() => setIsCommandOpen(false)}
          items={commandItems}
          onSelect={(item) => item.action?.()}
          user={currentUser}
          isTeacherMode={isTeacherMode}
          footerLabel={
            activeChapter
              ? isTeacherMode
                ? `${activeChapter.title} · 4XPH1`
                : activeChapter.title
              : 'Physics Studio'
          }
        />
      }
    >
      {/* Main Center Workspace */}
      {activeSection === 'settings' ? (
        <StudioSettingsPanel
          user={currentUser}
          isPreviewGuest={isPreviewGuest}
          isTeacherMode={isTeacherMode}
          onToggleTeacherMode={canToggleTeacherMode ? toggleTeacherMode : undefined}
          isTripleScience={isTripleScience}
          onToggleTripleScience={() => setIsTripleScience((prev) => !prev)}
          onSignOut={handleSignOut}
        />
      ) : !chapterId ? (
        <DashboardHome
          totalChapters={chapters.length}
          onOpenChapter1={() => {
            setActiveSection('lessons');
            navigate(`/dashboard/unit/${CHAPTER_1_UNIT_ID}/chapter/${CHAPTER_1_ID}`);
          }}
        />
      ) : isLoadingChapter ? (
        <div className="max-w-[820px] mx-auto px-6 py-8 space-y-4" aria-label="Loading chapter workspace">
          <div className="h-5 w-32 rounded bg-[#141414] animate-pulse" />
          <div className="h-8 w-2/3 rounded bg-[#141414] animate-pulse" />
          <div className="h-44 w-full rounded-lg bg-[#0D0D0D] border border-[#1F1F1F] animate-pulse" />
          <div className="h-64 w-full rounded-lg bg-[#0D0D0D] border border-[#1F1F1F] animate-pulse" />
        </div>
      ) : activeSection === 'lessons' ? (
        <LearningBlockPlayer
          blocks={blocks}
          activeBlock={activeBlock}
          progressByBlockId={progressByBlockId}
          isTeacherMode={isTeacherMode}
          onSelectBlock={(blk) => setActiveBlockId(blk.id)}
          onSaveProgress={handleSaveBlockProgress}
          onLaunchPractical={() => setActiveSection('practicals')}
          onSyncTutor={handleSyncTutor}
        />
      ) : activeSection === 'practicals' ? (
        isChapter1RampLab ? (
          <Suspense fallback={<div className="h-full flex items-center justify-center text-xs font-studio-mono text-[#8A8F98]">Loading Interactive Ramp Lab...</div>}>
            <RampLabPrototype
              session={session}
              isOpenPreview={isOpenPreview}
              isPreviewGuest={isPreviewGuest}
              embeddedInStudio={true}
              practicalResource={practicalResource}
              chapterTitle={activeChapter?.title || 'Movement and Position'}
              isTeacherMode={isTeacherMode}
              isTutorOpen={isTutorOpen}
              methodSheetOpen={isRampMethodSheetOpen}
              onCloseMethodSheet={() => setIsRampMethodSheetOpen(false)}
              onSyncTutor={handleSyncTutor}
              onReturnToChapter={() => setActiveSection('lessons')}
              onOpenTutor={() => setIsTutorOpen(true)}
              onToggleTutor={() => setIsTutorOpen((prev) => !prev)}
            />
          </Suspense>
        ) : (
          <PracticalGuideView
            practicalResource={practicalResource}
            chapterTitle={activeChapter?.title || 'Chapter Practical'}
            isTeacherMode={isTeacherMode}
            onSyncTutor={handleSyncTutor}
          />
        )
      ) : activeSection === 'worksheets' ? (
        <div className="h-full flex flex-col min-h-0">
          <div className="px-4 py-2 border-b border-white/[0.08] bg-[#0A0A0A] flex items-center justify-between gap-2 shrink-0">
            <span className="font-studio-display text-[13px] font-medium text-[#F5F5F5]">
              Worksheet &amp; Visual Resource Viewer
            </span>
            <button
              type="button"
              onClick={() => setShowWorksheetSearch((prev) => !prev)}
              className={[
                'h-7 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors',
                showWorksheetSearch
                  ? 'bg-[#00D4AA]/12 border-[#00D4AA]/40 text-[#00D4AA]'
                  : 'bg-[#141414] border-white/[0.08] text-[#9CA3AF] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
            </button>
          </div>
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <div className="flex-1 min-w-0 h-full overflow-y-auto scrollbar-thin">
              <HybridDocumentViewer
                resourceId={worksheetResource?.id}
                focus={worksheetFocus}
                onFocus={handleWorksheetFocus}
                conceptCardRefs={conceptCardRefs}
              />
            </div>
            {showWorksheetSearch && (
              <div className="w-80 h-full shrink-0 border-l border-white/[0.08]">
                <SearchPanel
                  resourceId={worksheetResource?.id}
                  isPreviewGuest={isPreviewGuest}
                  onNavigate={(result) => {
                    const page = result.source_refs?.page ?? result.page_number ?? null;
                    handleWorksheetFocus({
                      concept: result.source_refs?.concept || null,
                      focused_chunk: result.id || null,
                      page,
                      type: result.chunk_type || 'concept',
                    });
                  }}
                />
              </div>
            )}
          </div>
        </div>
      ) : activeSection === 'quiz' ? (
        <div className="h-full">
          <QuizEngine
            chapterId={chapterId}
            resourceId={worksheetResource?.id}
            isPreviewGuest={isPreviewGuest}
            isTeacherMode={isTeacherMode}
            onSyncTutor={handleSyncTutor}
            onOpenTutor={() => setIsTutorOpen(true)}
          />
        </div>
      ) : null}
    </StudioShell>
  );
};

export default VLEDashboard;
