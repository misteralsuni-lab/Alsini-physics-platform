import React, { useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Menu,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { EduvleBrandMark } from '../Navbar';
import { cleanStudentHeading } from '../../lib/studentModeText';
import { usePopoverFallback } from '../../lib/usePopoverFallback';

const STUDY_SURFACES = [
  { id: 'lessons', label: 'Lessons', icon: BookOpen },
  { id: 'practicals', label: 'Virtual Lab', icon: FlaskConical },
  { id: 'worksheets', label: 'Worksheet', icon: FileSpreadsheet },
  { id: 'quiz', label: 'Quiz', icon: CheckSquare },
];

/**
 * Strictly ONE 52px single-row flex Top Bar + silent 3px progress hairline for
 * `/dev/dashboard-calm` (zero persistent 2nd tab bar, zero absolute-position overlap).
 *
 * Persistent controls:
 * - Launchpad: [Syllabus], EDUVLE brand, Theme toggle (3)
 * - Active Study (Block 1): [Syllabus], Today's Focus, Topic Popover, Ctrl+K, Theme toggle (5)
 * - Active Study (Ramp Lab): [Syllabus], Today's Focus, Topic Popover, Method Sheet, Theme toggle (5)
 */
export default function CalmTopBar({
  viewMode = 'focus',
  chapterTitle = 'Movement and Position',
  activeSection = 'lessons',
  blocks = [],
  activeBlockId = null,
  completedBlockIds = [],
  progressPercent = 0,
  isTeacherMode = false,
  isChapter1RampLab = false,
  isSyllabusOpen = false,
  syllabusBtnRef = null,
  onOpenSyllabus,
  onReturnToFocusHome,
  onSelectSection,
  onSelectBlock,
  onOpenMethodSheet,
  onOpenCommandPalette,
  isLight = false,
  onToggleTheme,
}) {
  const rawId = useId();
  const topicPopoverId = `calm-topic-popover-${rawId.replace(/:/g, '')}`;
  const topicTriggerRef = useRef(null);
  const topicPopoverRef = useRef(null);
  const { isNative, fallbackOpen, toggleFallback, closeFallback } = usePopoverFallback(
    topicTriggerRef,
    topicPopoverRef
  );

  const completedSet = new Set(completedBlockIds);
  const safePercent = Math.max(0, Math.min(100, Number(progressPercent) || 0));

  const closeTopicPopover = () => {
    if (isNative) {
      try {
        topicPopoverRef.current?.hidePopover?.();
      } catch {
        // Ignore if already closed
      }
    } else {
      closeFallback();
    }
  };

  const handleChooseSection = (sectionId) => {
    onSelectSection?.(sectionId);
    closeTopicPopover();
  };

  const handleChooseBlock = (block) => {
    onSelectBlock?.(block);
    closeTopicPopover();
  };

  const activeSurfaceMeta =
    STUDY_SURFACES.find((s) => s.id === activeSection) || STUDY_SURFACES[0];

  return (
    <header className="calm-topbar-shell">
      <div className="calm-topbar">
        <div className="calm-topbar-left">
          <button
            ref={syllabusBtnRef}
            type="button"
            id="calm-open-syllabus-btn"
            onClick={onOpenSyllabus}
            aria-expanded={isSyllabusOpen}
            aria-controls="calm-syllabus-drawer"
            aria-label="Open syllabus drawer"
            className="calm-syllabus-btn"
          >
            <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Syllabus</span>
          </button>

          {viewMode === 'study' ? (
            <>
              <button
                type="button"
                onClick={onReturnToFocusHome}
                className="calm-back-focus-btn"
              >
                <ArrowLeft className="w-3.5 h-3.5 calm-cta-text shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Today&apos;s Focus</span>
                <span className="md:hidden">Focus</span>
              </button>

              {/* 1-tap Topic Breadcrumb Popover (Modern Web Guidance: viewport-aware-dropdowns) */}
              <button
                ref={topicTriggerRef}
                type="button"
                id="calm-topic-breadcrumb-btn"
                popoverTarget={isNative ? topicPopoverId : undefined}
                onClick={isNative ? undefined : toggleFallback}
                aria-expanded={isNative ? undefined : fallbackOpen}
                className="calm-breadcrumb-btn"
              >
                <span className="calm-breadcrumb-title">{chapterTitle}</span>
                <span className="calm-breadcrumb-surface hidden lg:inline">
                  {activeSurfaceMeta.label}
                </span>
                <ChevronDown className="w-3.5 h-3.5 calm-muted-text shrink-0" aria-hidden="true" />
              </button>

              <div
                ref={topicPopoverRef}
                id={topicPopoverId}
                popover="auto"
                className="calm-topic-popover"
              >
                <div className="calm-topic-popover-section">
                  <p className="calm-eyebrow-mono">Study Views</p>
                  <div className="calm-topic-surface-grid">
                    {STUDY_SURFACES.map((surface) => {
                      const Icon = surface.icon;
                      const isActive = activeSection === surface.id;
                      return (
                        <button
                          key={surface.id}
                          type="button"
                          onClick={() => handleChooseSection(surface.id)}
                          aria-current={isActive ? 'page' : undefined}
                          className="calm-topic-option"
                          data-active={isActive ? 'true' : 'false'}
                        >
                          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{surface.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {blocks.length > 0 && (
                  <div className="calm-topic-popover-section">
                    <p className="calm-eyebrow-mono">Chapter Learning Blocks</p>
                    <ul role="list" className="calm-topic-block-list">
                      {blocks.map((block, idx) => {
                        const isActive =
                          activeSection === 'lessons' && activeBlockId === block.id;
                        const isDone = completedSet.has(block.id);
                        const label = isTeacherMode
                          ? block.title
                          : cleanStudentHeading(block.title);
                        return (
                          <li key={block.id}>
                            <button
                              type="button"
                              onClick={() => handleChooseBlock(block)}
                              aria-current={isActive ? 'page' : undefined}
                              className="calm-topic-block-btn"
                              data-active={isActive ? 'true' : 'false'}
                            >
                              <span
                                className="calm-topic-block-num"
                                data-done={isDone ? 'true' : 'false'}
                                aria-hidden="true"
                              >
                                {isDone ? (
                                  <Check className="w-3 h-3" strokeWidth={2.5} />
                                ) : (
                                  idx + 1
                                )}
                              </span>
                              <span className="truncate">{label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Link to="/dev/hero-calm" className="calm-brand-link">
              <EduvleBrandMark className="w-5 h-5 shrink-0" />
              <span className="font-display font-bold text-sm tracking-[0.08em] uppercase">
                EDUVLE
              </span>
            </Link>
          )}
        </div>

        <div className="calm-topbar-right">
          {viewMode === 'study' &&
            (isChapter1RampLab ? (
              <button
                type="button"
                id="calm-open-method-sheet-btn"
                onClick={onOpenMethodSheet}
                className="calm-pill-btn"
              >
                <FileText className="w-3.5 h-3.5 calm-cta-text shrink-0" aria-hidden="true" />
                <span>Method Sheet</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label="Jump to topic with Ctrl+K"
                className="calm-jump-btn"
              >
                <Search className="w-3.5 h-3.5 calm-muted-text shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Jump...</span>
                <kbd className="calm-kbd hidden sm:inline-flex">Ctrl+K</kbd>
              </button>
            ))}

          <button
            type="button"
            id="calm-theme-toggle-btn"
            aria-pressed={isLight}
            aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            onClick={onToggleTheme}
            className="calm-theme-toggle"
          >
            {isLight ? (
              <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isLight ? 'Dark' : 'Light'}</span>
          </button>
        </div>
      </div>

      {/* Silent 3px Chapter Progress Hairline */}
      <div className="calm-topbar-hairline" aria-hidden="true">
        <div
          className="calm-topbar-hairline-fill"
          style={{ width: `${Math.max(safePercent, viewMode === 'study' ? 8 : 0)}%` }}
        />
      </div>
    </header>
  );
}
