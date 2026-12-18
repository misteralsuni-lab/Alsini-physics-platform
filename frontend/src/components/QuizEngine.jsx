import React, { useState, useEffect, useRef, useMemo, useId } from 'react';
import { supabase } from '../lib/supabaseClient';
import { API_BASE, ApiError, authenticatedFetch, formatApiError, parseApiErrorResponse } from '../lib/apiClient';
import {
  filterQuizQuestions,
  summarizeQuizMastery,
  validateQuizDraftAnswer,
  buildQuizTutorInteractiveState,
} from '../lib/chapter1QuizLogic';
import QuizFeedbackCard from './QuizFeedbackCard';
import QuizHeaderNav from './QuizHeaderNav';
import PreviewAuthNotice from './studio/PreviewAuthNotice';
import { Send, Lightbulb, Bot, Loader2, Sparkles, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

const CHAPTER_1_ID = 'b95f8fac-355e-4037-bc1f-2d3b2bf77140';

const QuizEngine = ({
  chapterId = CHAPTER_1_ID,
  resourceId = null,
  isPreviewGuest = false,
  isTeacherMode = false,
  onSyncTutor,
  onOpenTutor,
}) => {
  const effectiveChapterId = chapterId || CHAPTER_1_ID;
  const answerInputId = useId();
  const hintRegionId = useId();
  const errorRegionId = useId();

  const [questions, setQuestions] = useState([]);
  const [isLoadingBank, setIsLoadingBank] = useState(true);
  const [bankError, setBankError] = useState(null);
  const [blockFilter, setBlockFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [activeQuestionId, setActiveQuestionId] = useState(null);

  const [draftsByQid, setDraftsByQid] = useState({});
  const [resultsByQid, setResultsByQid] = useState({});
  const [attemptsByQid, setAttemptsByQid] = useState({});
  const [hintLevelByQid, setHintLevelByQid] = useState({});
  const [touchedByQid, setTouchedByQid] = useState({});

  const [isGrading, setIsGrading] = useState(false);
  const [gradingPhase, setGradingPhase] = useState(null);
  const [liveStatus, setLiveStatus] = useState('');
  const gradeAbortRef = useRef(null);

  useEffect(() => () => {
    gradeAbortRef.current?.abort();
    gradeAbortRef.current = null;
  }, []);

  useEffect(() => {
    if (isPreviewGuest) {
      setIsLoadingBank(false);
      return undefined;
    }
    const controller = new AbortController();
    const loadQuizBankAndAttempts = async () => {
      setIsLoadingBank(true);
      setBankError(null);
      try {
        const qParams = new URLSearchParams({ chapter_id: effectiveChapterId });
        if (resourceId) qParams.set('resource_id', resourceId);
        const bankRes = await authenticatedFetch(
          `${API_BASE}/api/quiz/questions?${qParams.toString()}`,
          { signal: controller.signal }
        );
        if (!bankRes.ok) throw await parseApiErrorResponse(bankRes);
        const bankData = await bankRes.json();
        if (controller.signal.aborted) return;

        const list = Array.isArray(bankData?.questions) ? bankData.questions : [];
        setQuestions(list);
        if (list.length > 0) {
          setActiveQuestionId((prev) =>
            prev && list.some((q) => q.question_id === prev) ? prev : list[0].question_id
          );
        }

        try {
          const attRes = await authenticatedFetch(
            `${API_BASE}/api/quiz/attempts?chapter_id=${encodeURIComponent(effectiveChapterId)}`,
            { signal: controller.signal }
          );
          if (attRes.ok && !controller.signal.aborted) {
            const attData = await attRes.json();
            const rows = Array.isArray(attData?.attempts) ? attData.attempts : [];
            const bestResults = {};
            const counts = {};
            for (const row of rows) {
              const qid = row.question_id || `ch1-q${String(row.question_index || 1).padStart(2, '0')}`;
              counts[qid] = (counts[qid] || 0) + 1;
              const score = Number(row.score ?? 0);
              const total = Number(row.max_score ?? 1);
              if (!bestResults[qid] || score >= bestResults[qid].marks_awarded) {
                bestResults[qid] = {
                  question_id: qid,
                  question_index: Number(row.question_index || 1),
                  marks_awarded: score,
                  total_marks: total,
                  explanation: row.ai_feedback || 'Saved attempt loaded.',
                  grading_mode: row.grading_mode || 'saved',
                  criteria_breakdown: Array.isArray(row.criteria_breakdown) ? row.criteria_breakdown : [],
                  attempt_saved: true,
                };
              }
            }
            setResultsByQid((prev) => ({ ...bestResults, ...prev }));
            setAttemptsByQid((prev) => ({ ...counts, ...prev }));
          }
        } catch {
          // Non-fatal history load failure
        }
      } catch (err) {
        if (err?.isAbort || controller.signal.aborted) return;
        setBankError(formatApiError(err).message);
      } finally {
        if (!controller.signal.aborted) setIsLoadingBank(false);
      }
    };
    loadQuizBankAndAttempts();
    return () => controller.abort();
  }, [effectiveChapterId, resourceId, isPreviewGuest]);

  const filteredQuestions = useMemo(
    () => filterQuizQuestions(questions, { blockIndex: blockFilter, typeGroup: typeFilter }),
    [questions, blockFilter, typeFilter]
  );

  const activeQuestion = useMemo(() => {
    if (filteredQuestions.length === 0) return null;
    return filteredQuestions.find((q) => q.question_id === activeQuestionId) || filteredQuestions[0];
  }, [filteredQuestions, activeQuestionId]);

  const activeIndexInFiltered = useMemo(
    () => (activeQuestion ? filteredQuestions.findIndex((q) => q.question_id === activeQuestion.question_id) : -1),
    [filteredQuestions, activeQuestion]
  );

  const mastery = useMemo(
    () => summarizeQuizMastery(questions, resultsByQid),
    [questions, resultsByQid]
  );

  const activeQid = activeQuestion?.question_id || '';
  const currentDraft = draftsByQid[activeQid] ?? '';
  const currentResult = resultsByQid[activeQid] || null;
  const currentHintLevel = hintLevelByQid[activeQid] || 0;
  const currentAttemptCount = attemptsByQid[activeQid] || 0;
  const isTouched = Boolean(touchedByQid[activeQid]);

  const draftValidation = useMemo(
    () => validateQuizDraftAnswer(activeQuestion, currentDraft),
    [activeQuestion, currentDraft]
  );
  const showValidationError = isTouched && !draftValidation.valid && !currentResult;

  const handleDraftChange = (val) => {
    if (activeQid) setDraftsByQid((prev) => ({ ...prev, [activeQid]: val }));
  };

  const handleRevealNextHint = () => {
    if (!activeQid || !activeQuestion) return;
    const maxHintSteps = (activeQuestion.nudges?.length || 0) + 1;
    setHintLevelByQid((prev) => ({
      ...prev,
      [activeQid]: Math.min(maxHintSteps, (prev[activeQid] || 0) + 1),
    }));
  };

  const handleAskTutorAboutQuestion = () => {
    if (!activeQuestion) return;
    const interactiveState = buildQuizTutorInteractiveState({
      question: activeQuestion,
      result: currentResult,
      attemptCount: currentAttemptCount,
      hintLevel: currentHintLevel,
    });
    if (typeof onSyncTutor === 'function') {
      onSyncTutor({
        interactiveState,
        prompt: `Can you guide me step by step on Question ${activeQuestion.question_index} (${activeQuestion.title}) without giving away the final answer?`,
      });
    }
    if (typeof onOpenTutor === 'function') onOpenTutor();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeQuestion || isGrading) return;
    setTouchedByQid((prev) => ({ ...prev, [activeQid]: true }));
    if (!draftValidation.valid) {
      setLiveStatus(draftValidation.message);
      return;
    }

    if (gradeAbortRef.current) gradeAbortRef.current.abort();
    const controller = new AbortController();
    gradeAbortRef.current = controller;
    setIsGrading(true);
    setGradingPhase('sending');
    setLiveStatus('Submitting your answer for marking.');

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id) {
        throw new ApiError(
          'Session expired or sign-in required (401). Please sign in again to submit answers.',
          { status: 401, code: 'AUTH_REQUIRED' }
        );
      }
      const response = await authenticatedFetch(`${API_BASE}/api/grade`, {
        method: 'POST',
        signal: controller.signal,
        onStatusChange: (phase) => {
          if (!controller.signal.aborted) setGradingPhase(phase);
        },
        body: JSON.stringify({
          student_id: session.user.id,
          chapter_id: effectiveChapterId,
          resource_id: resourceId || null,
          question_id: activeQuestion.question_id,
          question_index: activeQuestion.question_index,
          student_answer: currentDraft,
          max_score: activeQuestion.max_score,
          question_text: activeQuestion.question_text,
        }),
      });
      if (!response.ok) throw await parseApiErrorResponse(response);
      const result = await response.json();
      if (controller.signal.aborted) return;

      setResultsByQid((prev) => ({ ...prev, [activeQid]: result }));
      setAttemptsByQid((prev) => ({ ...prev, [activeQid]: (prev[activeQid] || 0) + 1 }));
      setLiveStatus(`Marked: ${result.marks_awarded} out of ${result.total_marks} marks awarded.`);
    } catch (error) {
      if (error?.isAbort || controller.signal.aborted) return;
      setResultsByQid((prev) => ({
        ...prev,
        [activeQid]: {
          marks_awarded: 0,
          total_marks: activeQuestion.max_score,
          explanation: formatApiError(error).message,
          isError: true,
        },
      }));
      setLiveStatus('Grading unavailable. Please try again.');
    } finally {
      if (gradeAbortRef.current === controller) {
        gradeAbortRef.current = null;
        setIsGrading(false);
        setGradingPhase(null);
      }
    }
  };

  const handleRetryQuestion = () => {
    if (!activeQid) return;
    setResultsByQid((prev) => {
      const next = { ...prev };
      delete next[activeQid];
      return next;
    });
    setTouchedByQid((prev) => ({ ...prev, [activeQid]: false }));
  };

  if (isLoadingBank) {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-4" aria-label="Loading Chapter 1 Quiz">
        <div className="h-14 rounded-xl bg-[#111] border border-white/10 animate-pulse" />
        <div className="h-64 rounded-2xl bg-[#111] border border-white/10 animate-pulse" />
      </div>
    );
  }

  if (isPreviewGuest) {
    return <PreviewAuthNotice title="Sign in to take the Chapter Quiz" description="Graded exam-style quizzes and saved attempts require a student account. Sign in to submit answers and receive AI examiner feedback." />;
  }

  if (bankError) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-200 text-sm">
          {bankError}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full max-w-4xl mx-auto p-4 sm:p-6 text-gray-200 overflow-y-auto scrollbar-thin">
      <div className="sr-only" aria-live="polite">{liveStatus}</div>

      <QuizHeaderNav
        mastery={mastery}
        blockFilter={blockFilter}
        typeFilter={typeFilter}
        onBlockFilterChange={setBlockFilter}
        onTypeFilterChange={setTypeFilter}
        filteredQuestions={filteredQuestions}
        activeQuestionId={activeQuestion?.question_id || null}
        resultsByQid={resultsByQid}
        onSelectQuestion={setActiveQuestionId}
      />

      {activeQuestion ? (
        <form onSubmit={handleSubmit} noValidate className="bg-[#111] border border-white/10 rounded-2xl p-6 shadow-lg mb-5 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-500" />
          <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-medium text-white">Question {activeQuestion.question_index}: {activeQuestion.title}</h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-300 uppercase">
                {activeQuestion.command_word}
              </span>
              {isTeacherMode && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300">
                  Spec {activeQuestion.spec_refs.join(', ')} ({activeQuestion.ao_tag})
                </span>
              )}
            </div>
            <span className="text-xs font-mono bg-white/5 border border-white/10 px-3 py-1 rounded-full text-gray-300">
              [{activeQuestion.max_score} {activeQuestion.max_score === 1 ? 'Mark' : 'Marks'}]
            </span>
          </div>

          <div className="text-gray-200 mb-5 leading-relaxed text-sm md:text-base prose prose-invert prose-emerald max-w-none">
            <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
              {activeQuestion.question_text}
            </ReactMarkdown>
          </div>

          {currentHintLevel > 0 && (
            <div className="mb-5 space-y-2">
              {(activeQuestion.nudges || []).slice(0, currentHintLevel).map((nudge, idx) => (
                <div key={idx} className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex gap-2.5 text-amber-200/90 text-sm prose prose-invert max-w-none prose-p:my-0">
                  <Lightbulb className="w-4 h-4 shrink-0 text-amber-400 mt-1" />
                  <div className="flex-1"><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{nudge}</ReactMarkdown></div>
                </div>
              ))}
              {currentHintLevel > (activeQuestion.nudges?.length || 0) && activeQuestion.examiner_hint && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl flex gap-2.5 text-emerald-200 text-sm prose prose-invert max-w-none prose-p:my-0">
                  <Sparkles className="w-4 h-4 shrink-0 text-emerald-400 mt-1" />
                  <div className="flex-1"><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{activeQuestion.examiner_hint}</ReactMarkdown></div>
                </div>
              )}
            </div>
          )}

          {activeQuestion.question_type === 'mcq' ? (
            <fieldset disabled={isGrading || Boolean(currentResult)} aria-describedby={showValidationError ? errorRegionId : undefined} className="space-y-2.5 mb-4">
              <legend className="text-sm font-medium text-gray-300 mb-2">Select one answer</legend>
              {(activeQuestion.options || []).map((opt) => {
                const checked = currentDraft.toLowerCase() === opt.id.toLowerCase();
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      checked ? 'bg-emerald-500/15 border-emerald-500/50 text-white' : 'bg-[#0A0A0A] border-white/10 text-gray-300 hover:border-white/25'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`mcq-${activeQuestion.question_id}`}
                      value={opt.id}
                      checked={checked}
                      onChange={() => handleDraftChange(opt.id)}
                      className="mt-1 accent-emerald-500"
                    />
                    <span className="text-sm prose prose-invert max-w-none prose-p:my-0">
                      <span className="font-mono font-semibold uppercase mr-2 text-emerald-400">{opt.id}.</span>
                      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]} components={{ p: ({ children }) => <span>{children}</span> }}>
                        {opt.label}
                      </ReactMarkdown>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <div className="space-y-2 mb-4">
              <label htmlFor={answerInputId} className="block text-sm font-medium text-gray-300">Your Physics Working and Answer</label>
              <p id={hintRegionId} className="text-xs text-gray-400">
                {activeQuestion.expected_unit_hint
                  ? `State the formula, show substitution, and include the unit (${activeQuestion.expected_unit_hint}).`
                  : 'Write clear mark-scheme steps with apparatus, controls, or physics reasoning.'}
              </p>
              <textarea
                id={answerInputId}
                value={currentDraft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onBlur={() => setTouchedByQid((prev) => ({ ...prev, [activeQid]: true }))}
                disabled={isGrading || Boolean(currentResult)}
                aria-invalid={showValidationError ? 'true' : 'false'}
                aria-describedby={showValidationError ? `${hintRegionId} ${errorRegionId}` : hintRegionId}
                placeholder="Write your formula, working, and final answer..."
                className="w-full bg-[#0A0A0A] border border-white/15 rounded-xl p-4 text-gray-200 min-h-[120px] focus:outline-none focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/30 transition-all font-mono text-sm disabled:opacity-60"
              />
            </div>
          )}

          {showValidationError && (
            <p id={errorRegionId} className="text-xs text-amber-300 mb-3">Error: {draftValidation.message}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRevealNextHint}
                disabled={isGrading || currentHintLevel > (activeQuestion.nudges?.length || 0)}
                className="flex items-center gap-1.5 text-xs text-gray-300 hover:text-amber-300 disabled:opacity-40 transition-colors px-3 py-2 rounded-lg border border-white/10 bg-[#0A0A0A]"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {currentHintLevel === 0
                    ? 'Show Step 1 Nudge'
                    : currentHintLevel <= (activeQuestion.nudges?.length || 0)
                      ? 'Show Examiner Hint'
                      : 'All Hints Shown'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleAskTutorAboutQuestion}
                className="flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200 transition-colors px-3 py-2 rounded-lg border border-sky-500/25 bg-sky-500/10"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Ask AI Tutor</span>
              </button>
            </div>

            {!currentResult ? (
              <button
                type="submit"
                disabled={isGrading}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-50 transition-all"
              >
                {isGrading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{gradingPhase === 'retrying' ? 'Waking server, retrying...' : 'Examiner reviewing...'}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit for Marking</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRetryQuestion}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-emerald-300 border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="p-6 rounded-2xl bg-[#111] border border-white/10 text-sm text-gray-400">
          No questions match the selected filters.
        </div>
      )}

      <QuizFeedbackCard result={currentResult} isTeacherMode={isTeacherMode} />

      {filteredQuestions.length > 1 && (
        <div className="flex justify-between items-center pt-1 pb-4">
          <button
            type="button"
            disabled={activeIndexInFiltered <= 0}
            onClick={() => setActiveQuestionId(filteredQuestions[activeIndexInFiltered - 1].question_id)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-white/10 bg-[#111] text-gray-300 disabled:opacity-40 hover:text-white"
          >
            <ChevronLeft className="w-4 h-4" /> Previous
          </button>
          <button
            type="button"
            disabled={activeIndexInFiltered >= filteredQuestions.length - 1}
            onClick={() => setActiveQuestionId(filteredQuestions[activeIndexInFiltered + 1].question_id)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-white/10 bg-[#111] text-gray-300 disabled:opacity-40 hover:text-white"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default QuizEngine;
