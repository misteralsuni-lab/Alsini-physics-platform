import React from 'react';
import { Link } from 'react-router-dom';
import {
  PanelLeftOpen,
  PanelLeftClose,
  Search,
  Sparkles,
  GraduationCap,
  Code2,
  Eye,
} from 'lucide-react';
import { canUseTeacherDevMode, resolveTeacherDevMode } from '../../lib/authHelpers';

export default function StudioTopBar({
  breadcrumbs = [],
  specBadge,
  showSidebarToggle = true,
  isSideMenuOpen = true,
  onToggleSideMenu,
  autoTuckedNotice = false,
  centerSlot = null,
  onOpenCommandPalette,
  progressSummary = null,
  isTutorOpen = true,
  onToggleTutor,
  user = null,
  isPreviewGuest = false,
  isTeacherMode = false,
  onToggleTeacherMode,
}) {
  const canToggleTeacherMode = canUseTeacherDevMode(user, import.meta.env.DEV);
  const effectiveTeacherMode = resolveTeacherDevMode(
    user,
    import.meta.env.DEV,
    isTeacherMode
  );
  return (
    <header className="h-11 shrink-0 bg-[#050505] border-b border-white/[0.08] px-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 select-none z-20">
      {/* Left: Retractable Sidebar Toggle + Clean Breadcrumbs */}
      <div className="flex items-center gap-2 min-w-0 justify-self-start">
        {showSidebarToggle && (
          <button
            type="button"
            onClick={onToggleSideMenu}
            title={isSideMenuOpen ? 'Collapse syllabus' : 'Expand syllabus'}
            aria-label={isSideMenuOpen ? 'Collapse syllabus' : 'Expand syllabus'}
            aria-expanded={isSideMenuOpen}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#8A8F98] hover:text-[#F5F5F5] hover:bg-[#161616] border border-transparent hover:border-white/[0.08] transition-colors duration-150 shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60"
          >
            {isSideMenuOpen ? (
              <PanelLeftClose className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <PanelLeftOpen className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        )}

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 text-[12.5px]">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={`${crumb.label}-${idx}`}>
              {idx > 0 && (
                <span className="text-[#4B5563] font-studio-mono text-[11px]" aria-hidden="true">
                  /
                </span>
              )}
              <span
                className={[
                  'truncate',
                  crumb.active ? 'text-[#F5F5F5] font-medium' : 'text-[#8A8F98]',
                ].join(' ')}
              >
                {crumb.label}
              </span>
            </React.Fragment>
          ))}
        </nav>

        {/* Spec badges appear ONLY in Teacher/Dev Mode */}
        {effectiveTeacherMode && specBadge && (
          <span className="hidden sm:inline-flex items-center font-studio-mono tabular-nums text-[11px] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/20 px-1.5 py-0.5 rounded shrink-0">
            {specBadge}
          </span>
        )}

        {autoTuckedNotice && (
          <span className="hidden md:inline-flex items-center font-studio-mono text-[10.5px] text-[#8A8F98] bg-[#0D0D0D] border border-white/[0.08] px-1.5 py-0.5 rounded shrink-0">
            Sidebar tucked
          </span>
        )}
      </div>

      {/* Center: Optional centerSlot (e.g. Method Sheet) + Command Palette trigger pill */}
      <div className="flex items-center justify-center gap-2 justify-self-center">
        {centerSlot}
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open quick jump command palette"
            className="h-7 px-2.5 rounded-md bg-[#0D0D0D] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#151515] text-[#8A8F98] hover:text-[#F5F5F5] transition-all duration-150 ease-out flex items-center gap-3 text-xs shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60"
          >
            <span className="flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[#6B7280]" strokeWidth={1.5} />
              <span className="hidden sm:inline">Jump to topic…</span>
              <span className="sm:hidden">Jump…</span>
            </span>
            <kbd className="hidden sm:inline-flex items-center gap-0.5 font-studio-mono text-[10.5px] text-[#6B7280] bg-[#050505] border border-white/[0.08] px-1.5 py-0.5 rounded leading-none">
              Ctrl K
            </kbd>
          </button>
        )}
      </div>

      {/* Right: Quiet ADR-0003 progress + Preview pill + Mode toggle + Tutor Dock toggle */}
      <div className="flex items-center gap-2 shrink-0 justify-self-end">
        {isPreviewGuest && (
          <Link
            to="/auth"
            title="Open Preview Mode: sign in to unlock AI Tutor, graded quizzes, and saved progress"
            aria-label="Open Preview Mode. Sign in to EDUVLE"
            className="h-7 px-2 rounded-md border border-[#00D4AA]/30 bg-[#00D4AA]/[0.08] hover:bg-[#00D4AA]/15 text-[#00D4AA] text-[11px] font-studio-mono inline-flex items-center gap-1.5 shrink-0 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60"
          >
            <Eye className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Preview</span>
            <span className="text-white/25 hidden sm:inline" aria-hidden="true">|</span>
            <span className="text-[#F5F5F5] font-sans font-medium">Sign in</span>
          </Link>
        )}
        {progressSummary && (
          <div
            className="hidden xl:flex items-center gap-2 text-[11.5px] font-studio-mono tabular-nums text-[#8A8F98] px-2 py-1 rounded-md bg-[#0A0A0A] border border-white/[0.06]"
            title="Chapter progress"
          >
            <span>
              <strong className="font-medium text-[#F5F5F5]">
                {progressSummary.completedBlocks}
              </strong>
              /{progressSummary.totalBlocks} Blocks
            </span>
            {effectiveTeacherMode && progressSummary.specRange && (
              <>
                <span className="text-white/15">·</span>
                <span>Spec {progressSummary.specRange}</span>
              </>
            )}
            <span className="text-white/15">·</span>
            <span className="text-[#00D4AA]">{progressSummary.totalXp} XP</span>
          </div>
        )}

        {canToggleTeacherMode && onToggleTeacherMode && (
          <button
            type="button"
            onClick={onToggleTeacherMode}
            aria-pressed={effectiveTeacherMode}
            title={
              effectiveTeacherMode
                ? 'Teacher/Dev Mode active: click for clean Student Mode'
                : 'Student Mode active: click for Teacher/Dev Mode (spec codes & provenance)'
            }
            className={[
              'h-7 px-2 rounded-md border text-[11.5px] font-medium flex items-center gap-1.5 transition-all duration-150 ease-out focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60',
              effectiveTeacherMode
                ? 'bg-[#FF6B35]/10 text-[#FF6B35] border-[#FF6B35]/35 hover:bg-[#FF6B35]/15'
                : 'bg-[#0A0A0A] text-[#8A8F98] border-white/[0.08] hover:text-[#F5F5F5] hover:bg-[#141414]',
            ].join(' ')}
          >
            {effectiveTeacherMode ? (
              <>
                <Code2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="hidden md:inline">Teacher / Dev</span>
              </>
            ) : (
              <>
                <GraduationCap className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} />
                <span className="hidden md:inline">Student</span>
              </>
            )}
          </button>
        )}

        {onToggleTutor && (
          <button
            type="button"
            onClick={onToggleTutor}
            aria-pressed={isTutorOpen}
            aria-label={isTutorOpen ? 'Close AI Tutor dock' : 'Open AI Tutor dock'}
            title="Toggle AI Tutor dock (Ctrl+.)"
            className={[
              'h-7 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-all duration-150 ease-out focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60',
              isTutorOpen
                ? 'bg-[#0D0D0D] text-[#F5F5F5] border-white/[0.12] hover:bg-[#161616]'
                : 'bg-transparent text-[#8A8F98] border-white/[0.08] hover:text-[#F5F5F5] hover:bg-[#161616]',
            ].join(' ')}
          >
            <span
              className={[
                'w-1.5 h-1.5 rounded-full transition-colors duration-150',
                isTutorOpen ? 'bg-[#00D4AA]' : 'bg-[#6B7280]',
              ].join(' ')}
            />
            <Sparkles className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} />
            <span>Tutor</span>
            <kbd className="hidden lg:inline-flex font-studio-mono text-[10px] text-[#6B7280] bg-[#050505] border border-white/[0.08] px-1 py-0.5 rounded leading-none">
              Ctrl .
            </kbd>
          </button>
        )}
      </div>
    </header>
  );
}
