import React, { useState, useRef, useEffect, useId } from 'react';
import { Bot, Send, User, ChevronDown, Sparkles, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { supabase } from '../lib/supabaseClient';
import {
  API_BASE,
  authenticatedFetch,
  formatApiError,
  parseApiErrorResponse,
} from '../lib/apiClient';
import { formatStudentOrTeacherText } from '../lib/studentModeText';
import { resolveTeacherDevMode } from '../lib/authHelpers';
import { usePopoverFallback } from '../lib/usePopoverFallback';

// Initial greeting — module-scoped stable constant for mount & chapter reset.
const INITIAL_MESSAGE = {
  id: 1,
  role: 'ai',
  text: 'Hello! I am your AI Physics Tutor. Click any graph point, worked example, or question—or ask me anything below—and we will work through it step by step.',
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
              <span className="text-[#6B7280] uppercase text-[9.5px]">
                {src.source_type || src.chunk_type || 'chunk'}
              </span>
              <button
                type="button"
                onClick={closeFallback}
                aria-label={`Close citation ${label}`}
                className="w-5 h-5 rounded flex items-center justify-center text-[#8A8F98] hover:text-[#F5F5F5] hover:bg-[#161616]"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="space-y-1 text-[#9CA3AF]">
            {src.resource_title && (
              <div>
                <span className="text-[#6B7280]">Resource:</span>{' '}
                <span className="text-[#F5F5F5]">{src.resource_title}</span>
              </div>
            )}
            {src.page != null && (
              <div>
                <span className="text-[#6B7280]">Page:</span>{' '}
                <span className="text-[#F5F5F5]">{src.page}</span>
              </div>
            )}
            {(src.specification_point_ref || src.spec_refs?.length > 0) && (
              <div>
                <span className="text-[#6B7280]">Spec:</span>{' '}
                <span className="text-[#F5F5F5]">
                  {src.specification_point_ref || src.spec_refs.join(', ')}
                </span>
              </div>
            )}
            <div className="pt-1 border-t border-white/[0.06] text-[9.5px] text-[#6B7280] space-y-0.5">
              <div>chunk_id: {src.chunk_id || '—'}</div>
              <div>
                similarity: {src.similarity != null ? src.similarity.toFixed(4) : '—'}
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
  user = null,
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
    setMessages((prev) => [...prev, newUserMsg]);
    setInputValue('');
    onClearSuggestedPrompt?.();
    setIsLoading(true);
    setLoadingPhase('sending');

    const formattedHistory = messages
      .filter(
        (msg) =>
          msg.id !== 1 &&
          !msg.isError &&
          typeof msg.text === 'string' &&
          msg.text.trim()
      )
      .map((msg) => ({
        role: msg.role === 'ai' ? 'model' : 'user',
        content: msg.text,
      }));

    const myGen = ++tutorGenRef.current;

    if (tutorAbortRef.current) {
      tutorAbortRef.current.abort();
    }
    const controller = new AbortController();
    tutorAbortRef.current = controller;

    try {
      const parsedPage =
        focus?.page != null && Number.isFinite(Number(focus.page))
          ? Math.trunc(Number(focus.page))
          : null;

      const hasContext = Boolean(
        chapterId || resourceId || lessonId || blockId || focus || interactiveState
      );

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

      const response = await authenticatedFetch(`${API_BASE}/api/tutor`, {
        method: 'POST',
        signal: controller.signal,
        onStatusChange: (phase) => {
          if (myGen === tutorGenRef.current) {
            setLoadingPhase(phase);
          }
        },
        body: JSON.stringify({
          student_prompt: userMessageText,
          history: formattedHistory,
          resource_id: resourceId || null,
          learning_context: learningContext,
        }),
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

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0A0A0A]">
      {/* Message History */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-3.5 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2.5 ${
              msg.role === 'user' ? 'flex-row-reverse ml-6' : 'mr-2'
            }`}
          >
            <div
              className={[
                'w-7 h-7 rounded-md flex items-center justify-center shrink-0 border',
                msg.role === 'user'
                  ? 'bg-[#141414] border-white/[0.12] text-[#F5F5F5]'
                  : msg.isError
                    ? 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
                    : 'bg-[#0D0D0D] border-[#00D4AA]/30 text-[#00D4AA]',
              ].join(' ')}
            >
              {msg.role === 'user' ? (
                <User className="w-3.5 h-3.5" strokeWidth={1.5} />
              ) : (
                <Bot className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
            </div>

            <div
              className={[
                'flex-1 min-w-0 p-3 rounded-lg border text-[13px] leading-relaxed',
                msg.role === 'user'
                  ? 'bg-[#141414] border-white/[0.1] text-[#F5F5F5]'
                  : msg.isError
                    ? 'bg-[#EF4444]/5 border-[#EF4444]/25 text-[#FECACA]'
                    : 'bg-[#0D0D0D] border-[#1F1F1F] text-[#D1D5DB]',
              ].join(' ')}
            >
              {msg.isError ? (
                <div role="alert" className="space-y-2">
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
                <div className="prose prose-invert prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-strong:text-[#F5F5F5] prose-code:text-[#00D4AA]">
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {msg.role === 'ai'
                      ? formatStudentOrTeacherText(msg.text, effectiveTeacherMode)
                      : msg.text}
                  </ReactMarkdown>
                </div>
              )}

              {/* Provenance citations & model tag appear ONLY in Teacher/Dev Mode */}
              {effectiveTeacherMode && msg.sources && msg.sources.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex flex-wrap gap-1.5">
                  {msg.sources.map((src, i) => (
                    <CitationChip key={src.chunk_id || i} src={src} index={i} />
                  ))}
                </div>
              )}

              {effectiveTeacherMode && msg.modelUsed && (
                <div className="mt-2 text-[10px] font-studio-mono text-[#6B7280] flex items-center gap-1">
                  <Bot className="w-2.5 h-2.5" />
                  <span>{msg.modelUsed.replace(/_/g, ' ')}</span>
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Calm progress indicator while Tutor responds */}
        {isLoading && (
          <div className="flex gap-2.5 mr-2">
            <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 bg-[#0D0D0D] border border-[#00D4AA]/30 text-[#00D4AA]">
              <Bot className="w-3.5 h-3.5" strokeWidth={1.5} />
            </div>
            <div className="flex-1 p-3 rounded-lg bg-[#0D0D0D] border border-[#1F1F1F] space-y-2">
              <div className="h-[2px] w-full bg-[#1A1A1A] rounded-full overflow-hidden">
                <div className="h-full w-2/3 bg-[#00D4AA] animate-pulse" />
              </div>
              <p role="status" aria-live="polite" className="text-[12px] text-[#9CA3AF]">
                {loadingPhase === 'retrying'
                  ? 'Server is waking up — retrying connection…'
                  : loadingPhase === 'waking'
                    ? 'Waking up the AI Tutor server (first request may take ~30s)…'
                    : 'Thinking through your physics context…'}
              </p>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Contextual One-Click Prompt Pill (from Graph / Self-Check / Worked Example) */}
      {suggestedPrompt && !isLoading && (
        <div className="px-3 py-2 border-t border-white/[0.06] bg-[#0D0D0D] shrink-0">
          <button
            type="button"
            onClick={() => sendPromptText(suggestedPrompt)}
            className="w-full text-left px-2.5 py-1.5 rounded-md bg-[#050505] border border-[#00D4AA]/30 hover:bg-[#141414] text-[12px] text-[#D1D5DB] hover:text-[#F5F5F5] flex items-start gap-2 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00D4AA] shrink-0 mt-0.5" />
            <span className="line-clamp-2">{suggestedPrompt}</span>
          </button>
        </div>
      )}

      {/* Chat Input */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-white/[0.08] bg-[#080808] shrink-0"
      >
        <div className="flex items-center gap-2 bg-[#0D0D0D] border border-white/[0.1] focus-within:border-[#00D4AA]/50 rounded-md px-3 py-2 transition-colors duration-150">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            disabled={isLoading}
            placeholder={
              loadingPhase === 'retrying'
                ? 'Retrying connection...'
                : loadingPhase === 'waking'
                  ? 'Waking up tutor server...'
                  : isLoading
                    ? 'Tutor is writing...'
                    : 'Ask your tutor a question...'
            }
            aria-label="Ask your tutor a question"
            className="flex-1 min-w-0 bg-transparent text-[13px] text-[#F5F5F5] placeholder:text-[#6B7280] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isLoading}
            aria-label="Send question to tutor"
            className="w-7 h-7 rounded-md flex items-center justify-center bg-[#00D4AA]/15 text-[#00D4AA] hover:bg-[#00D4AA]/25 disabled:opacity-35 disabled:pointer-events-none transition-colors duration-150 shrink-0"
          >
            <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </form>
    </div>
  );
}

export default TutorChatPanel;
