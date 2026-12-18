import React from 'react';
import { GraduationCap, Code2, Keyboard, LogOut, LogIn, Sliders } from 'lucide-react';
import { canUseTeacherDevMode, resolveTeacherDevMode } from '../../lib/authHelpers';

export default function StudioSettingsPanel({
  user = null,
  isPreviewGuest = false,
  isTeacherMode = false,
  onToggleTeacherMode,
  isTripleScience,
  onToggleTripleScience,
  onSignOut,
}) {
  const canToggleTeacherMode =
    canUseTeacherDevMode(user, import.meta.env.DEV) && typeof onToggleTeacherMode === 'function';
  const effectiveTeacherMode = resolveTeacherDevMode(
    user,
    import.meta.env.DEV,
    isTeacherMode
  );

  return (
    <div className="max-w-[760px] mx-auto px-6 py-8 space-y-6">
      <header className="pb-4 border-b border-white/[0.08] space-y-1.5">
        <div className="flex items-center gap-2 text-[#00D4AA] text-xs font-studio-mono uppercase tracking-[0.08em]">
          <Sliders className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Workspace Preferences</span>
        </div>
        <h2 className="font-studio-display text-xl font-semibold text-[#F5F5F5]">
          Studio Settings
        </h2>
        <p className="text-[14px] text-[#9CA3AF]">
          {canToggleTeacherMode
            ? 'Switch between a distraction-free student view and Teacher/Developer provenance controls.'
            : 'Manage your syllabus pathway, keyboard shortcuts, and session preferences.'}
        </p>
      </header>

      {/* Display Mode (authorized Teacher/Admin or local DEV only) & Pathway Filter */}
      {(canToggleTeacherMode || onToggleTripleScience) && (
        <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-5 space-y-4">
          {canToggleTeacherMode && (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 max-w-lg">
                <h3 className="font-studio-display text-[15px] font-medium text-[#F5F5F5]">
                  Display Mode
                </h3>
                <p className="text-[13.5px] text-[#9CA3AF] leading-relaxed">
                  <strong className="text-[#F5F5F5] font-medium">Student Mode</strong> keeps every page focused on clean words and calm progress with zero specification codes or citation IDs.{' '}
                  <strong className="text-[#F5F5F5] font-medium">Teacher / Dev Mode</strong> reveals specification codes, RAG citation provenance, and telemetry details.
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-[#050505] border border-white/[0.08] rounded-md p-1">
                <button
                  type="button"
                  onClick={() => effectiveTeacherMode && onToggleTeacherMode()}
                  className={[
                    'px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors duration-150',
                    !effectiveTeacherMode
                      ? 'bg-[#141414] text-[#F5F5F5] border border-[#00D4AA]/35'
                      : 'text-[#8A8F98] hover:text-[#F5F5F5]',
                  ].join(' ')}
                >
                  <GraduationCap className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} />
                  <span>Student</span>
                </button>
                <button
                  type="button"
                  onClick={() => !effectiveTeacherMode && onToggleTeacherMode()}
                  className={[
                    'px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors duration-150',
                    effectiveTeacherMode
                      ? 'bg-[#141414] text-[#FF6B35] border border-[#FF6B35]/35'
                      : 'text-[#8A8F98] hover:text-[#F5F5F5]',
                  ].join(' ')}
                >
                  <Code2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Teacher / Dev</span>
                </button>
              </div>
            </div>
          )}

          {/* Triple Science Pathway Filter */}
          {onToggleTripleScience && (
            <div
              className={[
                'flex items-center justify-between gap-4',
                canToggleTeacherMode ? 'pt-4 border-t border-white/[0.06]' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#F5F5F5]">
                  Include Separate (Triple) Physics Topics
                </div>
                <p className="text-[13px] text-[#9CA3AF]">
                  Show all Separate Science chapters alongside Double Award chapters in the syllabus sidebar.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isTripleScience}
                onClick={onToggleTripleScience}
                className={[
                  'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]',
                  isTripleScience ? 'bg-[#00D4AA]' : 'bg-[#1F1F1F]',
                ].join(' ')}
              >
                <span
                  className={[
                    'inline-block h-3.5 w-3.5 transform rounded-full bg-[#050505] transition-transform',
                    isTripleScience ? 'translate-x-4' : 'translate-x-1',
                  ].join(' ')}
                />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Keyboard Shortcuts */}
      <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2 text-[#F5F5F5] text-[14px] font-studio-display font-medium">
          <Keyboard className="w-4 h-4 text-[#00D4AA]" strokeWidth={1.5} />
          <span>Keyboard Shortcuts</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px]">
          <div className="flex items-center justify-between px-3 py-2 rounded-md bg-[#050505] border border-white/[0.06]">
            <span className="text-[#9CA3AF]">Quick Jump Palette</span>
            <kbd className="font-studio-mono text-[11px] text-[#F5F5F5] bg-[#141414] border border-white/[0.1] px-1.5 py-0.5 rounded">
              Ctrl + K
            </kbd>
          </div>
          <div className="flex items-center justify-between px-3 py-2 rounded-md bg-[#050505] border border-white/[0.06]">
            <span className="text-[#9CA3AF]">Toggle AI Tutor Dock</span>
            <kbd className="font-studio-mono text-[11px] text-[#F5F5F5] bg-[#141414] border border-white/[0.1] px-1.5 py-0.5 rounded">
              Ctrl + .
            </kbd>
          </div>
        </div>
      </section>

      {/* Account Sign Out / Preview Sign In */}
      {onSignOut && (
        <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-5 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="font-studio-display text-[14px] font-medium text-[#F5F5F5]">
              {isPreviewGuest ? 'Open Preview Session' : 'Session'}
            </h3>
            <p className="text-[13px] text-[#9CA3AF]">
              {isPreviewGuest
                ? 'Sign in to unlock the live AI Physics Tutor, graded quizzes, and saved XP progress.'
                : 'Sign out cleanly and clear local session state.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className={
              isPreviewGuest
                ? 'px-3.5 py-2 rounded-md border border-[#00D4AA]/35 bg-[#00D4AA]/12 text-[#00D4AA] hover:bg-[#00D4AA]/20 text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 shrink-0'
                : 'px-3.5 py-2 rounded-md border border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444] hover:bg-[#EF4444]/20 text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 shrink-0'
            }
          >
            {isPreviewGuest ? (
              <>
                <LogIn className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Sign In</span>
              </>
            ) : (
              <>
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Sign Out</span>
              </>
            )}
          </button>
        </section>
      )}
    </div>
  );
}
