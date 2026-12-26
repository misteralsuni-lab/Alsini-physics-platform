import React, { useState, useRef, useEffect, useId } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, User, ChevronDown, Sparkles, X } from 'lucide-react';
import ScannableMarkdown from './lesson/ScannableMarkdown';
import { supabase } from '../lib/supabaseClient';
import {
  API_BASE,
  authenticatedFetch,
  formatApiError,
  parseApiErrorResponse,
} from '../lib/apiClient';
import { sendTutorRequestWithColdStartRetry } from '../lib/tutorClient';
import { formatStudentOrTeacherText } from '../lib/studentModeText';
import { resolveTeacherDevMode } from '../lib/authHelpers';
import { usePopoverFallback } from '../lib/usePopoverFallback';

// Initial greeting — module-scoped stable constant for mount & chapter reset.
const INITIAL_MESSAGE = {
  id: 1,
  role: 'ai',
  text: 'Hello! I am your AI Physics Tutor. Click any graph point, worked example, or question, or ask me anything below, and we will work through it step by step.',
};

// Maps chunk_type -> compact prefix when server citation_label / asset_label is absent.
const CHUNK_TYPE_PREFIX = {
  concept: 'SRC',
  definition: 'SRC',
  relation: 'SRC',
  formula: 'EQ',
  figure: 'FIG',
  graph: 'FIG',
  table: 'TAB',
  plot: 'FIG',
  plotting_grid: 'TAB',
  question: 'QN',
  page_text: 'TXT',
  metadata: 'META',
  lesson_block: 'BLK',
  practical: 'PRC',
  examiner_note: 'EXM',
  worked_example: 'WE',
};

/**
 * Resolve server-canonical citation label (`asset_label` or `citation_label`)
 * without inventing client-side IDs for verified backend sources.
 */
function citationLabel(src, index) {
  if (src?.asset_label) return src.asset_label;
  if (src?.citation_label) return src.citation_label;

  const prefix =
    CHUNK_TYPE_PREFIX[src?.source_type] ||
    CHUNK_TYPE_PREFIX[src?.chunk_type] ||
    'SRC';
  const page = src?.page;
  if (page != null) {
    const pageLetter = String.fromCharCode(65 + ((page - 1) % 26));
    const idx = String(index + 1).padStart(2, '0');
    return `${prefix}-${pageLetter}${idx}`;
  }
  return `${prefix}-${String(index + 1).padStart(2, '0')}`;
}

/**
 * Native Popover API provenance citation chip — rendered ONLY in Teacher/Dev Mode
 * per locked Run 2 Student Mode vs. Teacher/Dev Mode rules.
 */
const CitationChip = ({ src, index }) => {
  const rawId = useId();
  const popoverId = `citation-pop-${rawId.replace(/:/g, '')}`;
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const { isNative, fallbackOpen, toggleFallback, closeFallback } = usePopoverFallback(
    triggerRef,
    popoverRef
  );
  const label = citationLabel(src, index);

  return (
    <div className="inline-block">
      <button
        ref={triggerRef}
        type="button"
        popoverTarget={popoverId}
        onClick={isNative ? undefined : toggleFallback}
        aria-expanded={isNative ? undefined : fallbackOpen}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#050505] border border-[#00D4AA]/25 text-[10px] text-[#00D4AA] font-studio-mono hover:border-[#00D4AA]/55 transition-colors"
        title={`${src.source_type || src.chunk_type || 'source'}${
          src.similarity != null ? ` · similarity: ${src.similarity.toFixed(4)}` : ''
        }`}
        aria-label={`Citation ${label} (teacher mode)`}
      >
        <span>{label}</span>
        <ChevronDown className="w-2.5 h-2.5" aria-hidden="true" />
      </button>
      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className="studio-popover min-w-[250px] max-w-[320px]"
      >
        <div className="p-3 text-[10.5px] font-studio-mono space-y-1.5">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-1.5">
            <span className="text-[#00D4AA] font-medium">[{label}]</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[#8F97A5] uppercase text-[0.625rem]">
                {src.source_type || src.chunk_type || 'chunk'}
              </span>
              <button
                type="button"
                onClick={closeFallback}
                aria-label={`Close citation ${label}`}
                className="w-5 h-5 rounded flex items-center justify-center text-[#9CA3AF] hover:text-[#F8FAFC] hover:bg-[#161616]"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="space-y-1 text-[#A1A9B7]">
            {src.resource_title && (
              <div>
                <span className="text-[#8F97A5]">Resource:</span>{' '}
                <span className="text-[#F8FAFC]">{src.resource_title}</span>
              </div>
            )}
            {src.page != null && (
              <div>
                <span className="text-[#8F97A5]">Page:</span>{' '}
                <span className="text-[#F8FAFC]">{src.page}</span>
              </div>
            )}
            {(src.specification_point_ref || src.spec_refs?.length > 0) && (
              <div>
                <span className="text-[#8F97A5]">Spec:</span>{' '}
                <span className="text-[#F8FAFC]">
                  {src.specification_point_ref || src.spec_refs.join(', ')}
                </span>
              </div>
            )}
            <div className="pt-1 border-t border-white/[0.06] text-[0.625rem] text-[#8F97A5] space-y-0.5">
              <div>chunk_id: {src.chunk_id || '--'}</div>
              <div>
                similarity: {src.similarity != null ? src.similarity.toFixed(4) : '--'}
              </div>
              {src.embedding_model && <div>model: {src.embedding_model}</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Live AI Physics Tutor chat surface mounted inside `ResizableTutorDock`.
 *
 * - Sends `LearningContext` (including `chapter_id`, `lesson_id`, `block_id`,
 *   `resource_id`, `focused_asset`, and strictly validated `interactive_state`)
 *   to `POST /api/tutor`.
 * - Performs full chapter-change reset (aborts in-flight requests, bumps
 *   generation counter, resets messages & loading status).
 * - Respects Student Mode (clean prose & stacked KaTeX only, zero chunk IDs
 *   or model tags) vs. Teacher/Dev Mode (full RAG provenance & model tag).
 */
export function TutorChatPanel({
  chapterId = null,
  lessonId = null,
  blockId = null,
  resourceId = null,
  focus = null,
  interactiveState = null,
  suggestedPrompt = null,
  onClearSuggestedPrompt,
  externalPrompt = null,
  onExternalPromptConsumed,
  emptyStateHeader = null,
  user = null,
  isPreviewGuest = false,
  isTeacherMode = false,
  onSwitchSection,
  onLoadingChange,
}) {
  const effectiveTeacherMode = resolveTeacherDevMode(
    user,
    import.meta.env.DEV,
    isTeacherMode
  );
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingPhase, setLoadingPhase] = useState(null);

  const tutorAbortRef = useRef(null);
  const tutorGenRef = useRef(0);
  const messageSeqRef = useRef(1);
  const messagesEndRef = useRef(null);
  const lastExternalPromptIdRef = useRef(null);
  const sendPromptRef = useRef(null);

  const nextMessageId = () => {
    messageSeqRef.current += 1;
    return `${Date.now()}-${messageSeqRef.current}`;
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  useEffect(() => {
    onLoadingChange?.(isLoading, loadingPhase);
  }, [isLoading, loadingPhase, onLoadingChange]);

  useEffect(() => {
    return () => {
      if (tutorAbortRef.current) {
        tutorAbortRef.current.abort();
        tutorAbortRef.current = null;
      }
    };
  }, []);

  // Complete chat & in-flight request reset on chapter change (Session 4A.2 + Issue #14).
  useEffect(() => {
    if (tutorAbortRef.current) {
      tutorAbortRef.current.abort();
      tutorAbortRef.current = null;
    }
    tutorGenRef.current += 1;
    setMessages([INITIAL_MESSAGE]);
    setInputValue('');
    setIsLoading(false);
    setLoadingPhase(null);
  }, [chapterId]);

  const handleReauthenticate = async () => {
    try {
      await supabase.auth.signOut();
    } finally {
      window.location.assign('/auth');
    }
  };

  const sendPromptText = async (rawText) => {
    const userMessageText = String(rawText || '').trim();
    if (!userMessageText || isLoading) return;

    const newUserMsg = { id: nextMessageId(), role: 'user', text: userMessageText };
    if (isPreviewGuest) {
      setMessages((prev) => [
        ...prev,
        newUserMsg,
        { id: nextMessageId(), role: 'ai', isPreviewNotice: true, text: 'Sign in to chat live with the AI Tutor.' },
      ]);
      setInputValue('');
      onClearSuggestedPrompt?.();
      return;
    }
    setMessages((prev) => [...prev, newUserMsg]);
    setInputValue('');
    onClearSuggestedPrompt?.();
    setIsLoading(true);
    setLoadingPhase('sending');

    const formattedHistory = messages
      .filter((msg) => msg.id !== 1 && !msg.isError && !msg.isPreviewNotice && typeof msg.text === 'string' && msg.text.trim())
      .map((msg) => ({ role: msg.role === 'ai' ? 'model' : 'user', content: msg.text }));

    const myGen = ++tutorGenRef.current;
    if (tutorAbortRef.current) tutorAbortRef.current.abort();
    const controller = new AbortController();
    tutorAbortRef.current = controller;

    try {
      const parsedPage = focus?.page != null && Number.isFinite(Number(focus.page)) ? Math.trunc(Number(focus.page)) : null;
      const hasContext = Boolean(chapterId || resourceId || lessonId || blockId || focus || interactiveState);

      const learningContext = hasContext
        ? {
            resource_id: resourceId || null,
            chapter_id: chapterId || null,
            lesson_id: lessonId || null,
            block_id: blockId || interactiveState?.block_id || null,
            focused_chunk: focus?.focused_chunk || null,
            focused_asset: focus?.asset_id || focus?.focused_asset || null,
            focused_asset_type: focus?.asset_type || null,
            focused_question: focus?.focused_question || null,
            page: parsedPage,
            interactive_state: interactiveState || null,
          }
        : null;

      const response = await sendTutorRequestWithColdStartRetry({
        url: `${API_BASE}/api/tutor`,
        init: {
          method: 'POST',
          signal: controller.signal,
          body: JSON.stringify({
            student_prompt: userMessageText,
            history: formattedHistory,
            resource_id: resourceId || null,
            learning_context: learningContext,
          }),
        },
        fetchImpl: (url, init) =>
          authenticatedFetch(url, {
            ...init,
            maxRetries: 0,
            onStatusChange: (phase) => {
              if (phase === 'waking' && myGen === tutorGenRef.current) setLoadingPhase('waking');
            },
          }),
        onWaking: () => {
          if (myGen === tutorGenRef.current) setLoadingPhase('waking');
        },
      });

      if (!response.ok) {
        throw await parseApiErrorResponse(response);
      }

      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error('The tutor server returned an unexpected response format.');
      }

      if (myGen !== tutorGenRef.current || controller.signal.aborted) return;

      let aiText = data?.response || '';
      const modelUsed = data?.model_used || '';
      const sources = Array.isArray(data?.sources) ? data.sources : [];

      // Intercept backend [SWITCH_TAB: ...] navigation tags
      const tabTracker = /\[SWITCH_TAB:\s*(.*?)\]/i;
      const match = aiText.match(tabTracker);
      if (match && match[1]) {
        const rawTab = match[1].trim().toLowerCase();
        aiText = aiText.replace(match[0], '').trim();
        const sectionMap = {
          lesson: 'lessons',
          lessons: 'lessons',
          worksheet: 'worksheets',
          worksheets: 'worksheets',
          simulation: 'practicals',
          practical: 'practicals',
          practicals: 'practicals',
          quiz: 'quiz',
        };
        if (sectionMap[rawTab] && onSwitchSection) {
          onSwitchSection(sectionMap[rawTab]);
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: nextMessageId(),
          role: 'ai',
          text: aiText,
          modelUsed,
          sources,
        },
      ]);
    } catch (error) {
      if (myGen !== tutorGenRef.current || error?.isAbort || controller.signal.aborted) {
        return;
      }
      const formatted = formatApiError(error);
      setMessages((prev) => [
        ...prev,
        {
          id: nextMessageId(),
          role: 'ai',
          text: formatted.message,
          isError: true,
          errorStatus: formatted.status,
          errorCode: formatted.code,
          isAuthError: formatted.isAuthError,
        },
      ]);
    } finally {
      if (tutorAbortRef.current === controller) {
        tutorAbortRef.current = null;
      }
      if (myGen === tutorGenRef.current) {
        setIsLoading(false);
        setLoadingPhase(null);
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendPromptText(inputValue);
  };

  sendPromptRef.current = sendPromptText;

  // Optional 1-tap contextual prompt trigger (e.g. from /dev/ramp-lab Ask About menu)
  useEffect(() => {
    if (!externalPrompt || !externalPrompt.id || !externalPrompt.text) return;
    if (lastExternalPromptIdRef.current === externalPrompt.id) return;
    if (isLoading) return;
    lastExternalPromptIdRef.current = externalPrompt.id;
    onExternalPromptConsumed?.();
    sendPromptRef.current?.(externalPrompt.text);
  }, [externalPrompt, isLoading, onExternalPromptConsumed]);

  const isEmptyConversation = messages.length <= 1 && !isLoading;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0A0A0A]">
      {/* Optional quiet topic chips when the Tutor conversation has not started yet */}
      {isEmptyConversation && emptyStateHeader && (
        <div className="px-3 py-2 border-b border-white/[0.08] bg-[#080808] shrink-0">
          {emptyStateHeader}
        </div>
      )}

      {/* Message History */}
      <div
        role="log"
        aria-label="AI Physics Tutor messages"
        aria-live="off"
        className="tutor-dock-messages flex-1 min-h-0 overflow-y-auto scrollbar-thin p-3.5 space-y-4"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`tutor-msg-row flex gap-2.5 ${
              msg.role === 'user' ? 'flex-row-reverse ml-6' : 'mr-1.5'
            }`}
          >
            <div
              className={[
                'w-7 h-7 rounded-md flex items-center justify-center shrink-0 border mt-0.5',
                msg.role === 'user'
                  ? 'bg-[#141414] border-white/[0.14] text-[#F8FAFC]'
                  : msg.isError
                    ? 'bg-[#EF4444]/10 border-[#EF4444]/35 text-[#EF4444]'
                    : 'bg-[#0D0D0D] border-[#00D4AA]/35 text-[#00D4AA]',
              ].join(' ')}
            >
              {msg.role === 'user' ? (
                <User className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Bot className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
              )}
            </div>

            <div
              className={[
                'tutor-msg-bubble flex-1 min-w-0 rounded-lg border',
                msg.role === 'user'
                  ? 'p-3 bg-[#141414] border-white/[0.12] text-[#FFFFFF]'
                  : msg.isError
                    ? 'p-3.5 bg-[#EF4444]/5 border-[#EF4444]/30 text-[#FECACA]'
                    : 'p-3.5 bg-[#0D0D0D] border-[#24262B] text-[#C8CDD5]',
              ].join(' ')}
            >
              {msg.isPreviewNotice ? (
                <div role="status" className="space-y-2 text-[0.875rem] leading-relaxed">
                  <p>{msg.text}</p>
                  <Link to="/auth" className="inline-flex items-center px-3 py-1.5 rounded-md bg-[#00D4AA]/15 border border-[#00D4AA]/35 text-xs font-medium text-[#00D4AA] hover:bg-[#00D4AA]/25 transition-colors">
                    Sign in
                  </Link>
                </div>
              ) : msg.isError ? (
                <div role="alert" className="space-y-2 text-[0.875rem] leading-relaxed">
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  {msg.isAuthError && (
                    <button
                      type="button"
                      onClick={handleReauthenticate}
                      className="inline-flex items-center px-3 py-1.5 rounded-md bg-[#EF4444]/20 border border-[#EF4444]/35 text-xs font-medium text-[#FEE2E2] hover:bg-[#EF4444]/30 transition-colors"
                    >
                      Sign in again
                    </button>
                  )}
                </div>
              ) : (
                <ScannableMarkdown variant="tutor" headingOffset={2}>
                  {msg.role === 'ai'
                    ? formatStudentOrTeacherText(msg.text, effectiveTeacherMode)
                    : msg.text}
                </ScannableMarkdown>
              )}

              {/* Provenance citations & model tag appear ONLY in Teacher/Dev Mode */}
              {effectiveTeacherMode && msg.sources && msg.sources.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-white/[0.08] flex flex-wrap gap-1.5">
                  {msg.sources.map((src, i) => (
                    <CitationChip key={src.chunk_id || i} src={src} index={i} />
                  ))}
                </div>
              )}

              {effectiveTeacherMode && msg.modelUsed && (
                <div className="mt-2 text-[0.6875rem] font-studio-mono text-[#8F97A5] flex items-center gap-1">
                  <Bot className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{msg.modelUsed.replace(/_/g, ' ')}</span>
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Calm progress indicator while Tutor responds */}
        {isLoading && (
          <div className="tutor-msg-row flex gap-2.5 mr-1.5">
            <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 bg-[#0D0D0D] border border-[#00D4AA]/35 text-[#00D4AA] mt-0.5">
              <Bot className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <div className="tutor-msg-bubble flex-1 p-3.5 rounded-lg bg-[#0D0D0D] border border-[#24262B] space-y-2">
              <div
                role="progressbar"
                aria-label="Generating tutor response"
                className="h-[2px] w-full bg-[#1A1A1A] rounded-full overflow-hidden"
              >
                <div className="h-full w-2/3 bg-[#00D4AA] animate-pulse" />
              </div>
              <p role="status" aria-live="polite" className="text-[0.8125rem] text-[#A1A9B7]">
                {loadingPhase === 'retrying'
                  ? 'Still waking up the physics tutor, trying once more…'
                  : loadingPhase === 'waking'
                    ? 'Waking up the physics tutor…'
                    : 'Thinking through your physics context…'}
              </p>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Contextual One-Click Prompt Pill (from Graph / Self-Check / Worked Example) */}
      {suggestedPrompt && !isLoading && (
        <div className="px-3 py-2 border-t border-white/[0.08] bg-[#0D0D0D] shrink-0">
          <button type="button" onClick={() => sendPromptText(suggestedPrompt)} className="w-full text-left px-3 py-2 rounded-md bg-[#050505] border border-[#00D4AA]/35 hover:bg-[#141414] text-[0.8125rem] text-[#E2E6EC] hover:text-[#F8FAFC] flex items-start gap-2 transition-colors leading-snug">
            <Sparkles className="w-3.5 h-3.5 text-[#00D4AA] shrink-0 mt-0.5" aria-hidden="true" />
            <span className="line-clamp-2">{suggestedPrompt}</span>
          </button>
        </div>
      )}

      {/* Chat Input (stays polished in Open Preview Mode without firing unauthenticated /api/tutor calls) */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-white/[0.08] bg-[#080808] shrink-0 space-y-1.5">
        <div className="flex items-center gap-2 bg-[#0D0D0D] border border-white/[0.12] focus-within:border-[#00D4AA]/55 rounded-md px-3 py-2 transition-colors duration-150">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            disabled={isLoading}
            placeholder={isPreviewGuest ? 'Sign in to chat live with the AI Tutor...' : loadingPhase === 'retrying' ? 'Retrying connection...' : loadingPhase === 'waking' ? 'Waking up the physics tutor...' : isLoading ? 'Tutor is writing...' : 'Ask your tutor a question...'}
            aria-label="Ask your tutor a question"
            className="flex-1 min-w-0 bg-transparent text-[0.875rem] text-[#F8FAFC] placeholder:text-[#8F97A5] focus:outline-none disabled:opacity-50"
          />
          <button type="submit" disabled={!inputValue.trim() || isLoading} aria-label="Send question to tutor" className="w-7 h-7 rounded-md flex items-center justify-center bg-[#00D4AA]/15 text-[#00D4AA] hover:bg-[#00D4AA]/25 disabled:opacity-35 disabled:pointer-events-none transition-colors duration-150 shrink-0">
            <Send className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        {isPreviewGuest && (
          <p className="text-[11px] text-[#8F97A5] flex items-center justify-between px-0.5">
            <span>Preview mode: live AI replies require sign-in.</span>
            <Link to="/auth" className="text-[#00D4AA] hover:underline font-medium">Sign in</Link>
          </p>
        )}
      </form>
    </div>
  );
}

export default TutorChatPanel;
