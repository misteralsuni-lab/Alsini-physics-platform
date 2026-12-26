import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { ResizableTutorDock } from '../studio';
import { TutorChatPanel } from '../InteractiveTutor';
import { CALM_TUTOR_WIDTH_STORAGE_KEY } from '../../lib/zpdFocusLogic';

const ZPD_STARTER_CHIPS = [
  {
    id: 'tiny-hint',
    label: 'Give me a tiny hint',
    prompt: 'Give me one small hint for the physics step I am looking at without giving away the answer.',
  },
  {
    id: 'which-equation',
    label: 'Which equation fits?',
    prompt: 'Which Edexcel Chapter 1 motion equation fits this problem, and what does each symbol represent?',
  },
  {
    id: 'analogy',
    label: 'Explain with an analogy',
    prompt: 'Explain this physics idea with a simple everyday analogy in short bullet points.',
  },
];

function useIsSheetViewport() {
  const [isSheet, setIsSheet] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023.98px)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(max-width: 1023.98px)');
    const handleChange = (e) => setIsSheet(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  return isSheet;
}

/**
 * Hybrid D2 AI Tutor Host for `/dev/dashboard-calm`:
 * - Collapsed (0px side chrome) on load with a quiet bottom-right floating
 *   `Ask Physics Tutor` pill (>= 44x44px, zero auto-popups, zero pulsing dots)
 * - >= 1024px (incl. 1280x800): slides open `ResizableTutorDock` side-by-side (push-aside)
 * - < 1024px (incl. 768x1024): opens as a ~55vh bottom sheet over a dim scrim
 *   with Escape + light-dismiss cleanly without squeezing study text
 * - Passes 3 ZPD starter chips to `TutorChatPanel`'s `emptyStateHeader` slot
 *   without modifying `InteractiveTutor.jsx`
 */
export default function CalmTutorHost({
  isOpen = false,
  onOpen,
  onClose,
  viewMode = 'focus',
  activeSection = 'lessons',
  tutorWidth = 360,
  onWidthChange,
  tutorContextUi = null,
  onClearFocus,
  tutorStatusLabel = null,
  onStatusLabelChange,
  activeChapterId = null,
  lessonId = null,
  blockId = null,
  resourceId = null,
  worksheetFocus = null,
  interactiveState = null,
  suggestedPrompt = null,
  onClearSuggestedPrompt,
  currentUser = null,
  isPreviewGuest = false,
  isTeacherMode = false,
  onSwitchSection,
}) {
  const isSheetViewport = useIsSheetViewport();
  const [externalPrompt, setExternalPrompt] = useState(null);
  const promptSeqRef = useRef(0);
  const pillRef = useRef(null);
  const sheetCloseBtnRef = useRef(null);
  const wasOpenRef = useRef(false);

  // Escape dismissal + focus management for < 1024px bottom sheet
  useEffect(() => {
    if (!isOpen || !isSheetViewport) return undefined;
    const rafId = window.requestAnimationFrame(() => {
      sheetCloseBtnRef.current?.focus();
    });
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSheetViewport, onClose]);

  // Restore focus to the floating pill when closing sheet
  useEffect(() => {
    if (wasOpenRef.current && !isOpen && isSheetViewport) {
      pillRef.current?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, isSheetViewport]);

  const handleStarterChipClick = (chip) => {
    promptSeqRef.current += 1;
    setExternalPrompt({ id: `zpd-chip-${promptSeqRef.current}`, text: chip.prompt });
  };

  const zpdStarterHeader = (
    <div className="calm-zpd-chips-wrap" aria-label="Quick tutor starter prompts">
      <p className="calm-eyebrow-mono">Quick starters</p>
      <div className="calm-zpd-chips-row">
        {ZPD_STARTER_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => handleStarterChipClick(chip)}
            className="calm-zpd-chip"
          >
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );

  const tutorChat = (
    <TutorChatPanel
      chapterId={activeChapterId}
      lessonId={lessonId}
      blockId={blockId}
      resourceId={resourceId}
      focus={worksheetFocus}
      interactiveState={interactiveState}
      suggestedPrompt={suggestedPrompt}
      onClearSuggestedPrompt={onClearSuggestedPrompt}
      externalPrompt={externalPrompt}
      onExternalPromptConsumed={() => setExternalPrompt(null)}
      emptyStateHeader={zpdStarterHeader}
      user={currentUser}
      isPreviewGuest={isPreviewGuest}
      isTeacherMode={isTeacherMode}
      onSwitchSection={onSwitchSection}
      onLoadingChange={(loading, phase) => {
        if (!loading) onStatusLabelChange?.(null);
        else if (phase === 'waking') onStatusLabelChange?.('Waking...');
        else if (phase === 'retrying') onStatusLabelChange?.('Retrying...');
        else onStatusLabelChange?.('Thinking...');
      }}
    />
  );

  if (!isOpen) {
    const raiseAboveFooter = viewMode === 'study' && activeSection === 'lessons';
    return (
      <button
        ref={pillRef}
        type="button"
        id="calm-floating-tutor-pill"
        onClick={onOpen}
        aria-expanded="false"
        aria-controls="calm-tutor-panel"
        className="calm-floating-tutor-pill"
        data-raised={raiseAboveFooter ? 'true' : 'false'}
      >
        <Sparkles className="w-4 h-4 calm-cta-text shrink-0" aria-hidden="true" />
        <span>Ask Physics Tutor</span>
      </button>
    );
  }

  // < 1024px: 55vh Bottom Sheet over dim scrim (light-dismiss + Escape, never squeezes study text)
  if (isSheetViewport) {
    return (
      <>
        <div
          className="calm-tutor-scrim"
          aria-hidden="true"
          onClick={onClose}
        />
        <section
          id="calm-tutor-panel"
          role="dialog"
          aria-modal="true"
          aria-label="AI Physics Tutor"
          className="calm-tutor-sheet dashboard-calm-reused-surface"
        >
          <div className="calm-tutor-sheet-header">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 calm-cta-text shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm font-semibold calm-heading-text m-0 truncate">
                AI Physics Tutor
              </h2>
              {tutorStatusLabel && (
                <span className="calm-mono-meta calm-cta-text">{tutorStatusLabel}</span>
              )}
            </div>
            <button
              ref={sheetCloseBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close AI Physics Tutor"
              className="calm-icon-btn"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="calm-tutor-sheet-body">{tutorChat}</div>
        </section>
      </>
    );
  }

  // >= 1024px (incl. 1280x800): Side-by-side push-aside ResizableTutorDock
  return (
    <div id="calm-tutor-panel" className="calm-tutor-wrapper dashboard-calm-reused-surface">
      <ResizableTutorDock
        isOpen={isOpen}
        onToggle={onClose}
        width={tutorWidth}
        onWidthChange={onWidthChange}
        storageKey={CALM_TUTOR_WIDTH_STORAGE_KEY}
        focusedContext={tutorContextUi}
        onClearFocus={tutorContextUi ? onClearFocus : undefined}
        isTeacherMode={isTeacherMode}
        statusLabel={tutorStatusLabel}
      >
        {tutorChat}
      </ResizableTutorDock>
    </div>
  );
}
