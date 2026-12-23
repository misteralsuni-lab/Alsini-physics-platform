import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  FileText,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import { EduvleBrandMark } from '../Navbar';

/**
 * Single-row 52px Focus-First Top Bar for `/dev/dashboard-calm`.
 * Houses on-demand Syllabus Drawer trigger, Focus/Brand link, Quick Jump (or
 * Ramp Lab Method Sheet), shared Dark/Light toggle, and on-demand AI Tutor toggle.
 */
export default function CalmTopBar({
  viewMode = 'focus',
  chapterTitle = 'Movement and Position',
  isChapter1RampLab = false,
  isSyllabusOpen = false,
  syllabusBtnRef = null,
  onOpenSyllabus,
  onReturnToFocusHome,
  onOpenMethodSheet,
  onOpenCommandPalette,
  isPreviewGuest = false,
  isLight = false,
  onToggleTheme,
  isTutorOpen = false,
  onToggleTutor,
}) {
  return (
    <header className="calm-topbar">
      <div className="calm-topbar-left">
        <button
          ref={syllabusBtnRef}
          type="button"
          onClick={onOpenSyllabus}
          aria-expanded={isSyllabusOpen}
          aria-controls="calm-syllabus-drawer"
          aria-label="Open syllabus drawer"
          className="calm-icon-btn"
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
        </button>

        {viewMode === 'study' ? (
          <button
            type="button"
            onClick={onReturnToFocusHome}
            className="calm-back-focus-btn"
          >
            <ArrowLeft className="w-3.5 h-3.5 calm-cta-text shrink-0" aria-hidden="true" />
            <span>Today&apos;s Focus</span>
          </button>
        ) : (
          <Link to="/dev/hero-calm" className="calm-brand-link">
            <EduvleBrandMark className="w-5 h-5" />
            <span className="font-display font-bold text-sm tracking-[0.08em] uppercase">
              EDUVLE
            </span>
          </Link>
        )}

        {viewMode === 'study' && (
          <span className="calm-topbar-crumb" title={chapterTitle}>
            {chapterTitle}
          </span>
        )}
      </div>

      <div className="calm-topbar-center">
        {isChapter1RampLab ? (
          <button
            type="button"
            id="calm-open-method-sheet-btn"
            onClick={onOpenMethodSheet}
            className="calm-pill-btn"
          >
            <FileText className="w-3.5 h-3.5 calm-cta-text" aria-hidden="true" />
            <span>Method Sheet</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open quick jump command palette"
            className="calm-jump-btn"
          >
            <Search className="w-3.5 h-3.5 calm-muted-text" aria-hidden="true" />
            <span className="hidden sm:inline">Jump to topic...</span>
            <span className="sm:hidden">Jump</span>
            <kbd className="calm-kbd hidden sm:inline-flex">Ctrl K</kbd>
          </button>
        )}
      </div>

      <div className="calm-topbar-right">
        {isPreviewGuest && (
          <Link
            to="/auth"
            aria-label="Preview session. Sign in to save progress"
            className="calm-preview-pill hidden md:inline-flex"
          >
            <Eye className="w-3.5 h-3.5 calm-cta-text" aria-hidden="true" />
            <span>Preview</span>
          </Link>
        )}

        <button
          type="button"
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

        <button
          type="button"
          aria-pressed={isTutorOpen}
          aria-label={isTutorOpen ? 'Close AI Tutor panel' : 'Open AI Tutor panel'}
          onClick={onToggleTutor}
          className="calm-tutor-toggle"
          data-open={isTutorOpen ? 'true' : 'false'}
        >
          <Sparkles className="w-3.5 h-3.5 calm-cta-text shrink-0" aria-hidden="true" />
          <span>AI Tutor</span>
        </button>
      </div>
    </header>
  );
}
