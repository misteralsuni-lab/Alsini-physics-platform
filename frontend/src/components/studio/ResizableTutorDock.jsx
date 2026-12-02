import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sparkles,
  X,
  Send,
  Crosshair,
  RotateCcw,
} from 'lucide-react';
import ScannableMarkdown from '../lesson/ScannableMarkdown';
import { formatStudentOrTeacherText } from '../../lib/studentModeText';

function clampWidth(val, min, max) {
  return Math.min(max, Math.max(min, Math.round(val)));
}

function readStoredWidth(storageKey, defaultWidth, minWidth, maxWidth) {
  if (typeof window === 'undefined') return defaultWidth;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return defaultWidth;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return defaultWidth;
    return clampWidth(parsed, minWidth, maxWidth);
  } catch {
    return defaultWidth;
  }
}

function persistWidth(storageKey, width) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, String(width));
  } catch {
    // Ignore storage quota / privacy mode restrictions
  }
}

const DEFAULT_MESSAGES = [
  {
    id: 'm1',
    role: 'assistant',
    text: 'Ready on Chapter 1. Click any point on the graph or the Self-Check card to focus my context.',
    citations: ['BLK-01', 'SPEC-1.3'],
  },
];

export default function ResizableTutorDock({
  isOpen = true,
  onToggle,
  width: controlledWidth,
  onWidthChange,
  minWidth = 300,
  maxWidth = 560,
  defaultWidth = 380,
  storageKey = 'eduvle.studio.tutorDockWidth',
  focusedContext = null,
  onClearFocus,
  messages: controlledMessages,
  onSendMessage,
  isTeacherMode = false,
  statusLabel = null,
  children,
}) {
  const [internalWidth, setInternalWidth] = useState(() =>
    readStoredWidth(storageKey, defaultWidth, minWidth, maxWidth)
  );
  const [isDragging, setIsDragging] = useState(false);
  const [internalMessages, setInternalMessages] = useState(DEFAULT_MESSAGES);
  const [draft, setDraft] = useState('');
  const dragStateRef = useRef({ active: false });
  const messagesEndRef = useRef(null);

  const activeWidth =
    typeof controlledWidth === 'number'
      ? clampWidth(controlledWidth, minWidth, maxWidth)
      : internalWidth;

  const activeMessages = controlledMessages || internalMessages;

  const commitWidth = useCallback(
    (next) => {
      const clamped = clampWidth(next, minWidth, maxWidth);
      if (typeof controlledWidth !== 'number') {
        setInternalWidth(clamped);
      }
      persistWidth(storageKey, clamped);
      onWidthChange?.(clamped);
    },
    [controlledWidth, minWidth, maxWidth, storageKey, onWidthChange]
  );

  useEffect(() => {
    const saved = readStoredWidth(storageKey, defaultWidth, minWidth, maxWidth);
    if (typeof controlledWidth === 'number' && saved !== controlledWidth) {
      onWidthChange?.(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  useEffect(() => {
    if (!children) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeMessages.length, focusedContext?.label, children]);

  const endDrag = useCallback(() => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }, []);

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragStateRef.current.active = true;
    setIsDragging(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragStateRef.current.active) return;
    const nextWidth = window.innerWidth - e.clientX;
    commitWidth(nextWidth);
  };

  const handleDoubleClick = () => {
    commitWidth(defaultWidth);
  };

  const handleSeparatorKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitWidth(activeWidth + 16);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitWidth(activeWidth - 16);
    } else if (e.key === 'Home' || e.key === 'Enter') {
      e.preventDefault();
      commitWidth(defaultWidth);
    }
  };

  const sendPrompt = (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    if (onSendMessage) {
      onSendMessage(trimmed, focusedContext);
      setDraft('');
      return;
    }

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const replyText = focusedContext
      ? `Looking at ${focusedContext.label}: ${focusedContext.tutorReply || focusedContext.detail}`
      : 'Use average speed = distance ÷ time and read the gradient of straight-line segments on a distance-time graph.';

    const citations = [
      focusedContext?.citation || 'BLK-01',
      focusedContext?.specRef ? `SPEC-${focusedContext.specRef}` : 'SPEC-1.3',
    ];

    setInternalMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: replyText,
        citations,
      },
    ]);
    setDraft('');
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    sendPrompt(draft);
  };

  if (!isOpen) {
    return null;
  }

  const focusLabel = focusedContext
    ? isTeacherMode && focusedContext.teacherLabel
      ? focusedContext.teacherLabel
      : formatStudentOrTeacherText(focusedContext.label, isTeacherMode)
    : 'Chapter Workspace';

  return (
    <aside
      aria-label="AI Physics Tutor dock"
      style={{ width: `${activeWidth}px` }}
      className="h-full max-w-[92vw] bg-[#0A0A0A] border-l border-white/[0.08] flex flex-col shrink-0 relative z-10"
    >
      {/* 6px invisible grab zone straddling the left border */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize AI Tutor dock"
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        aria-valuenow={activeWidth}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleSeparatorKeyDown}
        title="Drag to resize · Double-click to reset (380px)"
        className="absolute -left-[3px] top-0 bottom-0 w-[6px] cursor-col-resize select-none z-30 group focus:outline-none touch-none"
      >
        <div
          className={[
            'mx-auto h-full transition-all duration-150',
            isDragging
              ? 'w-[2px] bg-[#00D4AA] shadow-[0_0_10px_rgba(0,212,170,0.55)]'
              : 'w-[1px] bg-transparent group-hover:w-[2px] group-hover:bg-[#00D4AA] group-hover:shadow-[0_0_8px_rgba(0,212,170,0.4)] group-focus-visible:w-[2px] group-focus-visible:bg-[#00D4AA]',
          ].join(' ')}
        />
      </div>

      {/* Dock Header */}
      <div className="min-h-[2.5rem] px-3 py-1.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 select-none bg-[#0A0A0A]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#00D4AA] shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <h2 className="font-studio-display text-[0.875rem] font-medium text-[#F8FAFC] truncate">
            AI Physics Tutor
          </h2>
          {statusLabel && (
            <span className="font-studio-mono text-[0.625rem] text-[#00D4AA] truncate">
              {statusLabel}
            </span>
          )}
          {isTeacherMode && (
            <span className="font-studio-mono tabular-nums text-[0.6875rem] text-[#8F97A5]">
              {activeWidth}px
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {activeWidth !== defaultWidth && (
            <button
              type="button"
              onClick={() => commitWidth(defaultWidth)}
              title={`Reset width to ${defaultWidth}px`}
              aria-label={`Reset tutor width to ${defaultWidth}px`}
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-[#F8FAFC] hover:bg-[#161616] border border-transparent hover:border-white/[0.08] transition-colors duration-150"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              title="Close AI Tutor (Ctrl+.)"
              aria-label="Close Tutor Drawer"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-[#F8FAFC] hover:bg-[#161616] border border-transparent hover:border-white/[0.08] transition-colors duration-150"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Live Context Pill */}
      {focusedContext && (
        <div className="px-3 py-2 border-b border-white/[0.08] bg-[#0D0D0D] shrink-0 select-none">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 min-w-0 px-2 py-1 rounded-md bg-[#050505] border border-[#00D4AA]/30 text-[0.75rem] text-[#F8FAFC]">
              <Crosshair className="w-3 h-3 text-[#00D4AA] shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span className="truncate font-medium">Viewing: {focusLabel}</span>
            </div>

            {onClearFocus && (
              <button
                type="button"
                onClick={onClearFocus}
                aria-label="Clear context"
                className="text-[0.6875rem] font-studio-mono text-[#8F97A5] hover:text-[#F8FAFC] px-1.5 py-0.5 rounded hover:bg-[#161616] transition-colors duration-150 shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          {focusedContext.detail && (
            <p className="mt-1.5 text-[0.75rem] text-[#A1A9B7] leading-snug">
              {formatStudentOrTeacherText(focusedContext.detail, isTeacherMode)}
            </p>
          )}

          {isTeacherMode && focusedContext.formulaRef && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-studio-mono text-[0.625rem] text-[#8F97A5]">
              <span className="px-1.5 py-0.5 rounded bg-[#050505] border border-white/[0.08] text-[#00D4AA]">
                formula_ref: {focusedContext.formulaRef}
              </span>
              {focusedContext.specRef && (
                <span className="px-1.5 py-0.5 rounded bg-[#050505] border border-white/[0.08]">
                  Spec {focusedContext.specRef}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Body: Live InteractiveTutor slot or built-in dev preview */}
      {children ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
      ) : (
        <>
          <div className="tutor-dock-messages flex-1 min-h-0 overflow-y-auto scrollbar-thin p-3.5 space-y-3">
            {focusedContext?.suggestedPrompts?.length > 0 && (
              <div className="p-2.5 rounded-md bg-[#0D0D0D] border border-white/[0.08] space-y-2">
                <p className="font-studio-mono text-[0.625rem] uppercase tracking-[0.08em] text-[#8F97A5]">
                  Contextual Prompts
                </p>
                <div className="flex flex-col gap-1.5">
                  {focusedContext.suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendPrompt(prompt)}
                      className="text-left text-[0.78125rem] text-[#A1A9B7] hover:text-[#F8FAFC] px-2.5 py-1.5 rounded-md bg-[#0A0A0A] hover:bg-[#161616] border border-white/[0.08] hover:border-white/[0.16] transition-all duration-150"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeMessages.map((msg) => (
              <div
                key={msg.id}
                className={[
                  'tutor-msg-bubble p-3.5 rounded-lg border',
                  msg.role === 'user'
                    ? 'bg-[#141414] border-white/[0.12] text-[#FFFFFF] ml-4'
                    : 'bg-[#0D0D0D] border-[#24262B] text-[#C8CDD5]',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-studio-mono text-[0.625rem] uppercase tracking-wider text-[#8F97A5]">
                    {msg.role === 'user' ? 'Student' : 'Tutor'}
                  </span>
                  {isTeacherMode && msg.citations?.length > 0 && (
                    <div className="flex items-center gap-1">
                      {msg.citations.map((cit) => (
                        <span
                          key={cit}
                          className="font-studio-mono text-[0.625rem] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/20 px-1 py-0.5 rounded"
                        >
                          {cit}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <ScannableMarkdown variant="tutor" headingOffset={2}>
                  {msg.text}
                </ScannableMarkdown>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="p-2.5 border-t border-white/[0.08] bg-[#080808] shrink-0"
          >
            <div className="flex items-center gap-1.5 bg-[#0D0D0D] border border-white/[0.1] focus-within:border-[#00D4AA]/45 rounded-md px-2.5 py-1.5 transition-colors duration-150">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask your tutor a question..."
                aria-label="Ask the AI Physics Tutor"
                className="flex-1 min-w-0 bg-transparent text-[0.8125rem] text-[#F8FAFC] placeholder:text-[#8F97A5] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send message"
                className="w-6 h-6 rounded flex items-center justify-center bg-[#00D4AA]/15 text-[#00D4AA] hover:bg-[#00D4AA]/25 disabled:opacity-35 disabled:pointer-events-none transition-colors duration-150"
              >
                <Send className="w-3 h-3" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </form>
        </>
      )}
    </aside>
  );
}
