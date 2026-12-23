import React, { useEffect, useRef, useCallback, useId } from 'react';
import {
  X,
  BookOpen,
  GraduationCap,
  Code2,
  LogOut,
  LogIn,
  Layers,
} from 'lucide-react';
import { canUseTeacherDevMode, resolveTeacherDevMode } from '../../lib/authHelpers';

/**
 * Native <dialog> slide-over Syllabus Navigation Drawer.
 * Follows Modern Web Guidance (`navigation-drawer` + `dialog`):
 * - Modal <dialog> opened via showModal() (native inert, top-layer, focus return)
 * - Horizontal scroll-snap swipe surface + IntersectionObserver state sync
 * - @supports-gated scroll-driven backdrop fade with JS scroll fallback
 * - scroll-initial-target fallback for Firefox/Safari
 */
export default function CalmSyllabusDrawer({
  isOpen = false,
  onClose,
  triggerRef = null,
  groups = [],
  activeChapterId = null,
  onSelectChapter,
  onOpenFocusHome,
  progress = null,
  isLoading = false,
  user = null,
  isPreviewGuest = false,
  isTeacherMode = false,
  onToggleTeacherMode,
  isTripleScience = true,
  onToggleTripleScience,
  onSignOut,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const scrollerRef = useRef(null);
  const sheetRef = useRef(null);
  const isClosingRef = useRef(false);

  const canToggleTeacher =
    canUseTeacherDevMode(user, import.meta.env.DEV) &&
    typeof onToggleTeacherMode === 'function';
  const effectiveTeacherMode = resolveTeacherDevMode(
    user,
    import.meta.env.DEV,
    isTeacherMode
  );

  const requestSlideClose = useCallback(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !dialog.open) {
      onClose?.();
      return;
    }
    isClosingRef.current = true;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!scroller || prefersReduced || scroller.offsetWidth === 0) {
      dialog.close();
      isClosingRef.current = false;
      onClose?.();
      return;
    }
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
  }, [onClose]);

  // Open / close native modal <dialog> when `isOpen` prop changes
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog) return undefined;

    let cancelled = false;

    const openAnimated = async () => {
      if (dialog.open) return;
      isClosingRef.current = false;
      dialog.showModal();
      triggerRef?.current?.setAttribute('aria-expanded', 'true');

      if (!scroller) return;
      const supportsInitialTarget =
        typeof CSS !== 'undefined' &&
        typeof CSS.supports === 'function' &&
        CSS.supports('scroll-initial-target', 'nearest');

      if (!supportsInitialTarget) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
        await new Promise((resolve) =>
          window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))
        );
      }

      if (!cancelled && dialog.open) {
        scroller.scrollTo({ left: 0, behavior: 'auto' });
      }
    };

    if (isOpen) {
      openAnimated();
    } else if (dialog.open && !isClosingRef.current) {
      dialog.close();
      triggerRef?.current?.setAttribute('aria-expanded', 'false');
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, triggerRef]);

  // IntersectionObserver sync + fallback backdrop fade + cancel/light-dismiss handlers
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return undefined;

    const visibleThreshold =
      typeof window !== 'undefined' && window.innerWidth > 0
        ? Math.min(0.05, 1 / window.innerWidth)
        : 0.01;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry || !dialog.open) return;
        if (entry.intersectionRatio < visibleThreshold && isClosingRef.current) {
          dialog.close();
          isClosingRef.current = false;
          triggerRef?.current?.setAttribute('aria-expanded', 'false');
          onClose?.();
        }
      },
      { root: dialog, threshold: [visibleThreshold, 1] }
    );
    observer.observe(sheet);

    const supportsScrollTimeline =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('animation-timeline: scroll()');

    const handleScrollFallback = () => {
      if (!sheet.offsetWidth) return;
      const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / sheet.offsetWidth));
      dialog.style.setProperty('--drawer-backdrop', String(ratio));
    };

    if (!supportsScrollTimeline) {
      scroller.addEventListener('scroll', handleScrollFallback, { passive: true });
    }

    const handleCancel = (event) => {
      if (event.cancelable) {
        event.preventDefault();
        requestSlideClose();
      }
    };

    const handleNativeClose = () => {
      isClosingRef.current = false;
      triggerRef?.current?.setAttribute('aria-expanded', 'false');
      onClose?.();
    };

    const handleBackdropClick = (event) => {
      if (!sheet.contains(event.target)) {
        requestSlideClose();
      }
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleNativeClose);
    dialog.addEventListener('click', handleBackdropClick);

    return () => {
      observer.disconnect();
      if (!supportsScrollTimeline) {
        scroller.removeEventListener('scroll', handleScrollFallback);
      }
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleNativeClose);
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [onClose, requestSlideClose, triggerRef]);

  const completed = progress?.completedBlocks ?? 0;
  const total = progress?.totalBlocks ?? 4;

  return (
    <dialog
      ref={dialogRef}
      id="calm-syllabus-drawer"
      aria-labelledby={titleId}
      className="calm-drawer"
    >
      <div ref={scrollerRef} className="calm-drawer-scroller">
        <div ref={sheetRef} className="calm-drawer-sheet">
          {/* Drawer Header */}
          <div className="calm-drawer-header">
            <div className="min-w-0">
              <p className="calm-eyebrow-mono">Edexcel IGCSE Physics</p>
              <h1 id={titleId} className="calm-drawer-title">
                Course Syllabus
              </h1>
            </div>
            <button
              type="button"
              autoFocus
              onClick={requestSlideClose}
              aria-label="Close syllabus drawer"
              className="calm-icon-btn"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="calm-drawer-body">
            {onOpenFocusHome && (
              <button
                type="button"
                onClick={() => {
                  onOpenFocusHome();
                  requestSlideClose();
                }}
                className="calm-drawer-home-btn"
              >
                <Layers className="w-4 h-4 calm-cta-text shrink-0" aria-hidden="true" />
                <span>Today&apos;s Focus Home</span>
              </button>
            )}

            {/* Calm Progress Summary */}
            {progress && (
              <div className="calm-drawer-progress">
                <div className="calm-drawer-progress-meta">
                  <span>
                    {completed}/{total} parts completed
                  </span>
                  <span className="calm-cta-text">{progress.totalXp} XP</span>
                </div>
                <progress
                  className="calm-progress"
                  value={completed}
                  max={Math.max(1, total)}
                  aria-label={`${completed} of ${total} chapter parts completed`}
                />
              </div>
            )}

            {/* Units & Chapters */}
            <nav aria-label="Units and chapters" className="calm-drawer-nav">
              {isLoading ? (
                <div className="calm-drawer-skeleton" aria-label="Loading syllabus">
                  <div className="calm-skeleton-line" />
                  <div className="calm-skeleton-line" />
                  <div className="calm-skeleton-line" />
                </div>
              ) : groups.length === 0 ? (
                <p className="calm-muted-text text-xs px-2 py-4 m-0">
                  No syllabus units loaded yet.
                </p>
              ) : (
                groups.map((group, idx) => (
                  <details
                    key={group.id}
                    className="calm-drawer-unit"
                    open={idx === 0 || group.items.some((i) => i.id === activeChapterId)}
                  >
                    <summary className="calm-drawer-unit-summary">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{group.label}</span>
                    </summary>
                    <ul role="list" className="calm-drawer-chapter-list">
                      {group.items.map((item) => {
                        const isActive = item.id === activeChapterId;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              aria-current={isActive ? 'page' : undefined}
                              onClick={() => {
                                onSelectChapter?.(item);
                                requestSlideClose();
                              }}
                              className="calm-drawer-chapter-btn"
                            >
                              <span className="truncate">{item.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                ))
              )}
            </nav>
          </div>

          {/* Drawer Footer: Pathway, Authorized Teacher Mode, Auth */}
          <div className="calm-drawer-footer">
            {onToggleTripleScience && (
              <div className="calm-drawer-pref-row">
                <span className="text-xs calm-body-text">Separate (Triple) topics</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isTripleScience}
                  aria-label="Include Separate Triple Physics topics"
                  onClick={onToggleTripleScience}
                  className="calm-switch"
                  data-checked={isTripleScience ? 'true' : 'false'}
                >
                  <span className="calm-switch-thumb" aria-hidden="true" />
                </button>
              </div>
            )}

            {canToggleTeacher && (
              <button
                type="button"
                aria-pressed={effectiveTeacherMode}
                onClick={onToggleTeacherMode}
                className="calm-drawer-mode-btn"
                data-active={effectiveTeacherMode ? 'true' : 'false'}
              >
                {effectiveTeacherMode ? (
                  <>
                    <Code2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Teacher / Dev Mode: On</span>
                  </>
                ) : (
                  <>
                    <GraduationCap className="w-4 h-4 shrink-0 calm-cta-text" aria-hidden="true" />
                    <span>Student Mode (Clean)</span>
                  </>
                )}
              </button>
            )}

            {onSignOut && (
              <button
                type="button"
                onClick={() => {
                  requestSlideClose();
                  onSignOut();
                }}
                className="calm-drawer-auth-btn"
                data-guest={isPreviewGuest ? 'true' : 'false'}
              >
                {isPreviewGuest ? (
                  <>
                    <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Sign In to Save Progress</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Sign Out</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
