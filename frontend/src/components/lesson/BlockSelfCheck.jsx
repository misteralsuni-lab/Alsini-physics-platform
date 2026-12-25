import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  Sparkles,
  BookOpen,
  Save,
} from 'lucide-react';
import ScannableMarkdown from './ScannableMarkdown';
import { buildSafeInteractiveState } from '../../lib/kinematicsMath';
import { formatStudentOrTeacherText } from '../../lib/studentModeText';
import { normalizeCalmProseMath } from '../../lib/calmStudyContent';

/**
 * Curated untimed AfL self-check questions aligned verbatim to Chapter 1's
 * 4 Learning Blocks in content/lessons/G9-T1-W1-movement-and-position-slides.md.
 */
const CHAPTER1_SELF_CHECKS = {
  1: {
    formulaRef: 'ch1.average_speed',
    reflectionPrompt: 'In one line, explain what a flat horizontal line on a distance-time graph means.',
    remediationTip:
      'Review the gradient calipers above: steady speed is total distance divided by time taken, and steeper lines mean faster speeds.',
    questions: [
      {
        id: 'ch1-b1-q1',
        prompt: 'A toy car moves $4.5\\text{ m}$ in $3.0\\text{ s}$ at a steady speed. What is its average speed?',
        options: [
          { id: 'a', label: '$0.67\\text{ m/s}$', feedback: 'Check the order of division: speed is distance divided by time, not time divided by distance.' },
          { id: 'b', label: '$1.5\\text{ m/s}$', isCorrect: true, feedback: 'Correct: $v = \\dfrac{s}{t} = \\dfrac{4.5}{3.0} = 1.5\\text{ m/s}$.' },
          { id: 'c', label: '$7.5\\text{ m/s}$', feedback: 'You added distance and time instead of dividing distance by time.' },
          { id: 'd', label: '$13.5\\text{ m/s}$', feedback: 'Multiplying gives $s \\times t$ rather than speed. Try dividing distance by time.' },
        ],
        nudges: [
          'Start by listing what you know: distance $s = 4.5\\text{ m}$ and time $t = 3.0\\text{ s}$.',
          'Substitute into $v = \\dfrac{s}{t}$ and divide $4.5$ by $3.0$.',
        ],
      },
      {
        id: 'ch1-b1-q2',
        prompt: 'On a distance-time graph, a line segment is completely flat (horizontal). What does this show?',
        options: [
          { id: 'a', label: 'The object is moving at constant non-zero speed', feedback: 'Constant non-zero speed is a straight sloped line. A flat line has zero gradient.' },
          { id: 'b', label: 'The object is stationary (at rest)', isCorrect: true, feedback: 'Correct: distance stays unchanged (0 m moved), so the gradient is zero and speed is 0 m/s.' },
          { id: 'c', label: 'The object is accelerating steadily', feedback: 'Accelerating produces an upward-curving line getting steeper.' },
        ],
        nudges: [
          'Check how much the distance changes along a flat horizontal line.',
          'Since distance does not change (0 m moved), the gradient is zero and speed is 0 m/s.',
        ],
      },
    ],
  },
  2: {
    formulaRef: 'ch1.acceleration',
    reflectionPrompt: 'In one line, why should you time a toy car from the front bumper crossing each mark?',
    remediationTip:
      'Use the formula triangle scaffold above: list $u$, $v$, and $t$ first, then substitute into $a = \\dfrac{v - u}{t}$.',
    questions: [
      {
        id: 'ch1-b2-q1',
        prompt: 'A ball rolling down a slope speeds up from $1.0\\text{ m/s}$ to $6.0\\text{ m/s}$ in $2.5\\text{ s}$. What is its acceleration?',
        options: [
          { id: 'a', label: '$2.0\\text{ m/s}^2$', isCorrect: true, feedback: 'Correct: $a = \\dfrac{v - u}{t} = \\dfrac{6.0 - 1.0}{2.5} = \\dfrac{5.0}{2.5} = 2.0\\text{ m/s}^2$.' },
          { id: 'b', label: '$2.4\\text{ m/s}^2$', feedback: 'Remember to subtract the initial velocity $u = 1.0\\text{ m/s}$ before dividing by $t$.' },
          { id: 'c', label: '$2.8\\text{ m/s}^2$', feedback: 'Subtract $u$ from $v$ ($6.0 - 1.0$), rather than adding them.' },
          { id: 'd', label: '$12.5\\text{ m/s}^2$', feedback: 'Divide the change in velocity by time taken, rather than multiplying.' },
        ],
        nudges: [
          'Identify the knowns first: $u = 1.0\\text{ m/s}$, $v = 6.0\\text{ m/s}$, $t = 2.5\\text{ s}$.',
          'Compute the change in velocity $v - u = 5.0\\text{ m/s}$, then divide by $2.5\\text{ s}$.',
        ],
      },
      {
        id: 'ch1-b2-q2',
        prompt: 'In a ramp investigation measuring the average speed of a toy car between two marked lines, why should you repeat the timing at least 3 times and calculate a mean (or use light gates)?',
        options: [
          { id: 'a', label: 'To reduce human reaction-time error and spot any anomalous readings', isCorrect: true, feedback: 'Correct: repeating runs lets you discard anomalies and average out random stopwatch reaction-time error, while light gates remove human reaction time altogether.' },
          { id: 'b', label: 'To change the release height of the toy car on every run', feedback: 'Keep the release mark and ramp angle constant so it remains a fair test.' },
          { id: 'c', label: 'So you do not need to measure the distance with a metre ruler', feedback: 'You always need an accurate distance $s$ read at eye level on a metre ruler to compute $v = \\dfrac{s}{t}$.' },
        ],
        nudges: [
          'Think about what happens when starting and stopping a handheld stopwatch by eye.',
          'Repeating readings helps identify anomalies and reduces random reaction-time error; light gates time automatically.',
        ],
      },
    ],
  },
  3: {
    formulaRef: 'ch1.vt_area',
    reflectionPrompt: 'In one line, distinguish what gradient and area represent on a velocity-time graph.',
    remediationTip:
      'Toggle the Synchronized d-t ↔ v-t view and Area tool above: slope gives acceleration, while the shaded area between the line and time axis gives distance.',
    questions: [
      {
        id: 'ch1-b3-q1',
        prompt: 'On a velocity-time graph, which feature gives the **distance travelled**?',
        options: [
          { id: 'a', label: 'The gradient of the line', feedback: 'The gradient of a $v$-$t$ graph gives acceleration, not distance.' },
          { id: 'b', label: 'The area between the graph line and the time axis', isCorrect: true, feedback: 'Correct: splitting the area into rectangles and triangles gives total distance travelled.' },
          { id: 'c', label: 'The y-intercept only', feedback: 'The y-intercept only tells you the initial velocity $u$ at $t = 0$.' },
        ],
        nudges: [
          'Look at the units: multiplying velocity ($\\text{m/s}$) by time ($\\text{s}$) gives metres ($\\text{m}$).',
          'Multiplying height ($v$) by width ($t$) corresponds to the area under the line.',
        ],
      },
      {
        id: 'ch1-b3-q2',
        prompt: 'A cyclist accelerates uniformly from rest to $8.0\\text{ m/s}$ in $4.0\\text{ s}$. What distance does she travel during these $4.0\\text{ s}$?',
        options: [
          { id: 'a', label: '$16\\text{ m}$', isCorrect: true, feedback: 'Correct: triangle area $= \\dfrac{1}{2} \\times 4.0 \\times 8.0 = 16\\text{ m}$.' },
          { id: 'b', label: '$32\\text{ m}$', feedback: 'Because velocity increases from $0$ to $8.0\\text{ m/s}$, the shape is a triangle, so remember the $\\dfrac{1}{2}$ factor.' },
          { id: 'c', label: '$2.0\\text{ m}$', feedback: '$\\dfrac{8.0}{4.0} = 2.0\\text{ m/s}^2$ is the acceleration (gradient), not the distance (area).' },
        ],
        nudges: [
          'Sketch or inspect the $v$-$t$ graph from $0\\text{ s}$ to $4\\text{ s}$: it forms a right triangle.',
          'Area of a triangle $= \\dfrac{1}{2} \\times \\text{base} \\times \\text{height}$.',
        ],
      },
    ],
  },
  4: {
    formulaRef: 'ch1.uniform_acceleration',
    reflectionPrompt: 'In one line, when is it valid to use $v^2 = u^2 + (2 \\times a \\times s)$?',
    remediationTip:
      'Always list $u, v, a, s$ before substituting into $v^2 = u^2 + 2as$, and check that acceleration is uniform (constant).',
    questions: [
      {
        id: 'ch1-b4-q1',
        prompt: 'A cyclist accelerates uniformly from $4.0\\text{ m/s}$ to $12.0\\text{ m/s}$ over $80\\text{ m}$. What is her acceleration?',
        options: [
          { id: 'a', label: '$0.10\\text{ m/s}^2$', feedback: 'Make sure you square both velocities ($12^2 = 144$ and $4^2 = 16$) before subtracting.' },
          { id: 'b', label: '$0.80\\text{ m/s}^2$', isCorrect: true, feedback: 'Correct: $144 = 16 + 160a \\Rightarrow a = \\dfrac{128}{160} = 0.80\\text{ m/s}^2$.' },
          { id: 'c', label: '$1.60\\text{ m/s}^2$', feedback: 'Remember the factor of $2$ in $2 \\times a \\times s = 160a$.' },
        ],
        nudges: [
          'List your knowns: $u = 4.0\\text{ m/s}$, $v = 12.0\\text{ m/s}$, $s = 80\\text{ m}$. Time $t$ is not given.',
          'Substitute into $v^2 = u^2 + 2as$: $12^2 = 4^2 + 2 \\times a \\times 80$, so $144 - 16 = 160a$.',
        ],
      },
      {
        id: 'ch1-b4-q2',
        prompt: 'What physical condition MUST be true to apply $v^2 = u^2 + (2 \\times a \\times s)$?',
        options: [
          { id: 'a', label: 'The object must start from rest', feedback: 'No, $u$ can be any initial speed (just like $4.0\\text{ m/s}$ above).' },
          { id: 'b', label: 'The acceleration must be uniform (constant)', isCorrect: true, feedback: 'Correct: this equation holds only when acceleration is constant.' },
          { id: 'c', label: 'The velocity must stay constant', feedback: 'If velocity is constant, $a = 0$ and speed does not change.' },
        ],
        nudges: [
          'Check the key vocabulary term linked to this equation.',
          'Think about whether $a$ can vary during the journey in $v^2 = u^2 + 2as$.',
        ],
      },
    ],
  },
};

export default function BlockSelfCheck({
  block,
  progressRow = null,
  isTeacherMode = false,
  calmVariant = false,
  onSaveProgress,
  onSyncTutor,
  onReviewGraph,
}) {
  const blockIndex = block?.block_index || 1;
  const config = CHAPTER1_SELF_CHECKS[blockIndex] || CHAPTER1_SELF_CHECKS[1];
  const fmt = (text) => (calmVariant && !isTeacherMode ? normalizeCalmProseMath(text) : text);
  const parsedRemediation = fmt(
    formatStudentOrTeacherText(block?.metadata?.solo_remediation?.[0]?.remediation_guidance || config.remediationTip, isTeacherMode)
  );
  const reflectionLabel = fmt(formatStudentOrTeacherText(block?.reflection_prompt || config.reflectionPrompt, isTeacherMode));

  const [answers, setAnswers] = useState({});
  const [nudgeLevel, setNudgeLevel] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [attempts, setAttempts] = useState(progressRow?.self_check_attempts || 0);
  const [reflectionText, setReflectionText] = useState(progressRow?.reflection_text || '');
  const [isSaving, setIsSaving] = useState(false);
  const [reflectionSaved, setReflectionSaved] = useState(false);

  // Reset local check state ONLY when switching blocks.
  useEffect(() => {
    setAnswers({}); setNudgeLevel({}); setSubmitted(false);
    setAttempts(progressRow?.self_check_attempts || 0);
    setReflectionText(progressRow?.reflection_text || '');
    setReflectionSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block?.id]);

  // Hydrate persisted attempts / reflection if loaded asynchronously after mount
  useEffect(() => {
    if (typeof progressRow?.self_check_attempts === 'number') {
      setAttempts((prev) => Math.max(prev, progressRow.self_check_attempts));
    }
    if (progressRow?.reflection_text) {
      setReflectionText((prev) => (prev ? prev : progressRow.reflection_text));
    }
  }, [progressRow?.self_check_attempts, progressRow?.reflection_text]);

  const totalQuestions = config.questions.length;
  const answeredCount = Object.keys(answers).length;
  const correctCount = config.questions.reduce((acc, q) => {
    const picked = q.options.find((opt) => opt.id === answers[q.id]);
    return acc + (picked?.isCorrect ? 1 : 0);
  }, 0);
  const percent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const passed = submitted && percent >= 80;
  const needsRemediation = submitted && percent < 80;

  const handleSubmitCheck = async () => {
    if (answeredCount < totalQuestions) return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    setSubmitted(true);

    const isNowComplete = percent >= 80;
    const remediationTriggered = percent < 80;

    if (onSaveProgress) {
      setIsSaving(true);
      try {
        await onSaveProgress(block, {
          status: isNowComplete ? 'completed' : 'needs_remediation',
          is_completed: isNowComplete || Boolean(progressRow?.is_completed),
          xp_awarded:
            isNowComplete || progressRow?.is_completed
              ? Math.max(progressRow?.xp_awarded || 0, block?.xp_value ?? 25)
              : progressRow?.xp_awarded || 0,
          self_check_score: percent,
          self_check_attempts: nextAttempts,
          self_check_results: {
            correct: correctCount,
            total: totalQuestions,
            answers,
          },
          remediation_triggered: remediationTriggered,
          reflection_text: reflectionText.trim() || progressRow?.reflection_text || null,
        });
      } finally {
        setIsSaving(false);
      }
    }
  };

  const handleSaveReflection = async (e) => {
    e.preventDefault();
    const cleaned = reflectionText.trim().slice(0, 500);
    if (!cleaned || !onSaveProgress) return;
    setIsSaving(true);
    try {
      await onSaveProgress(block, {
        status: progressRow?.is_completed ? 'completed' : 'in_progress',
        is_completed: Boolean(progressRow?.is_completed),
        xp_awarded: progressRow?.xp_awarded || 0,
        reflection_text: cleaned,
      });
      setReflectionSaved(true);
    } finally {
      setIsSaving(false);
    }
  };

  const askTutorForQuestion = (question, idx) => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      blockId: block?.id || null,
      blockSlug: block?.slug || null,
      specRefs: block?.spec_refs || [],
      mode: 'self_check',
      formulaRef: config.formulaRef,
      selfCheck: {
        questionIndex: idx,
        questionId: question.id,
        score: submitted ? correctCount : undefined,
        maxScore: totalQuestions,
        percent: submitted ? percent : undefined,
        attemptCount: attempts,
        remediationTriggered: needsRemediation,
      },
    });
    onSyncTutor(telemetry, {
      label: `Self-Check Q${idx + 1}`,
      teacherLabel: `Self-Check Q${idx + 1} · ${question.id}`,
      detail: 'Give me a small Socratic hint without giving away the final answer.',
      formulaRef: config.formulaRef,
      specRef: (block?.spec_refs || []).join('–'),
      suggestedPrompt: `I am working on Self-Check Question ${idx + 1}. Can you give me a small Socratic nudge to start without revealing the answer?`,
    });
  };

  return (
    <section
      aria-label="Untimed self-check"
      className="bg-[#0D0D0D] border border-[#24262B] rounded-lg overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          {(!calmVariant || isTeacherMode) ? (
            <p className="font-studio-mono text-[0.75rem] uppercase tracking-wider font-semibold text-[#00D4AA]">
              Stage 4 · Untimed Self-Check
            </p>
          ) : (
            <p className="font-studio-mono text-[0.75rem] text-[#A1A9B7] m-0">
              {progressRow?.is_completed
                ? `Completed · +${progressRow.xp_awarded || block?.xp_value || 25} XP`
                : `Untimed · +${block?.xp_value || 25} XP on completion`}
            </p>
          )}
          <h3 className="font-studio-display text-[1.25rem] font-bold text-[#FFFFFF] m-0">
            Check Your Understanding
          </h3>
        </div>
        {(!calmVariant || isTeacherMode) && (
          <span className="font-studio-mono text-[0.75rem] text-[#A1A9B7]">
            {progressRow?.is_completed
              ? `Completed · +${progressRow.xp_awarded || block?.xp_value || 25} XP`
              : `Untimed · +${block?.xp_value || 25} XP on completion`}
          </span>
        )}
      </div>

      <div className={calmVariant ? 'p-4 space-y-4' : 'p-4 sm:p-5 space-y-5'}>
        {config.questions.map((q, qIdx) => {
          const pickedId = answers[q.id];
          const pickedOpt = q.options.find((o) => o.id === pickedId);
          const currentNudge = nudgeLevel[q.id] || 0;
          const useSingleColumn = calmVariant && q.options.some((o) => o.label.length > 26);

          return (
            <div key={q.id} className="p-4 rounded-md bg-[#050505] border border-white/[0.09] space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-baseline gap-2.5 flex-1 min-w-0">
                  <span className="font-studio-mono text-[0.75rem] font-semibold text-[#00D4AA] shrink-0">Q{qIdx + 1}.</span>
                  <ScannableMarkdown variant="lesson" className="text-[#FFFFFF] flex-1 min-w-0">
                    {fmt(q.prompt)}
                  </ScannableMarkdown>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setNudgeLevel((prev) => ({ ...prev, [q.id]: Math.min(q.nudges.length, (prev[q.id] || 0) + 1) }))}
                    disabled={currentNudge >= q.nudges.length}
                    className="min-h-[1.75rem] px-2.5 py-1 rounded-md bg-[#141414] border border-white/[0.1] hover:border-[#6C5CE7]/45 text-[0.75rem] text-[#D1D5DB] hover:text-[#F8FAFC] disabled:opacity-40 flex items-center gap-1 transition-colors"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[#A79BFF]" aria-hidden="true" />
                    <span>{currentNudge === 0 ? 'Hint' : 'Next Hint'}</span>
                  </button>
                  {!calmVariant && (
                    <button
                      type="button"
                      onClick={() => askTutorForQuestion(q, qIdx)}
                      className="min-h-[1.75rem] px-2.5 py-1 rounded-md bg-[#141414] border border-white/[0.1] hover:border-[#00D4AA]/40 text-[0.75rem] text-[#D1D5DB] hover:text-[#00D4AA] flex items-center gap-1 transition-colors"
                    >
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>Tutor</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Progressive ZPD Socratic Nudges */}
              {currentNudge > 0 && (
                <div className="p-3.5 rounded-md bg-[#0D0D0D] border-l-2 border-[#6C5CE7] space-y-2 text-[#C8CDD5]">
                  {q.nudges.slice(0, currentNudge).map((nudge, nIdx) => (
                    <div key={nIdx} className="flex items-baseline gap-2.5">
                      <span className="font-studio-mono text-[0.6875rem] text-[#A79BFF] shrink-0">Hint {nIdx + 1}:</span>
                      <div className="flex-1 min-w-0">
                        <ScannableMarkdown variant="lesson">{fmt(nudge)}</ScannableMarkdown>
                      </div>
                    </div>
                  ))}
                  {calmVariant && (
                    <div className="pt-1 flex justify-end">
                      <button type="button" onClick={() => askTutorForQuestion(q, qIdx)} className="text-[0.75rem] font-studio-mono text-[#00D4AA] hover:underline inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        <span>Ask Tutor for another hint</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Answer Options (1-column stack for longer sentence options; 2-column for concise values) */}
              <div className={`grid grid-cols-1 ${useSingleColumn ? '' : 'sm:grid-cols-2'} gap-2.5`}>
                {q.options.map((opt) => {
                  const isPicked = pickedId === opt.id;
                  const showCorrect = submitted && opt.isCorrect;
                  const showWrong = submitted && isPicked && !opt.isCorrect;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setAnswers((prev) => ({ ...prev, [q.id]: opt.id }));
                      }}
                      className={[
                        'px-3.5 py-2.5 rounded-md border text-left text-[0.875rem] transition-colors duration-150 flex items-center gap-2.5',
                        showCorrect
                          ? 'bg-[#22C55E]/10 border-[#22C55E]/45 text-[#FFFFFF]'
                          : showWrong
                            ? 'bg-[#FF6B35]/10 border-[#FF6B35]/45 text-[#FFFFFF]'
                            : isPicked
                              ? 'bg-[#141414] border-[#00D4AA]/55 text-[#FFFFFF]'
                              : 'bg-[#0D0D0D] border-white/[0.1] text-[#C8CDD5] hover:bg-[#141414] hover:border-white/[0.2]',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'w-5 h-5 rounded font-studio-mono text-[0.6875rem] uppercase flex items-center justify-center shrink-0 border',
                          isPicked
                            ? 'bg-[#00D4AA]/15 border-[#00D4AA]/55 text-[#00D4AA]'
                            : 'bg-[#050505] border-white/[0.14] text-[#9CA3AF]',
                        ].join(' ')}
                      >
                        {opt.id}
                      </span>
                      <div className="min-w-0 flex-1">
                        <ScannableMarkdown variant="lesson" inline>{fmt(opt.label)}</ScannableMarkdown>
                      </div>
                      {showCorrect && <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" aria-hidden="true" />}
                      {showWrong && <XCircle className="w-4 h-4 text-[#FF6B35] shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              {/* Per-question diagnostic feedback after checking */}
              {submitted && pickedOpt && (
                <div
                  className={[
                    'px-3.5 py-2.5 rounded-md border flex items-start gap-2.5',
                    pickedOpt.isCorrect
                      ? 'bg-[#22C55E]/[0.08] border-[#22C55E]/30 text-[#A7F3D0]'
                      : 'bg-[#FF6B35]/[0.08] border-[#FF6B35]/30 text-[#FED7AA]',
                  ].join(' ')}
                >
                  {pickedOpt.isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-1" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#FF6B35] shrink-0 mt-1" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <ScannableMarkdown variant="lesson" className="text-inherit">{fmt(pickedOpt.feedback)}</ScannableMarkdown>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSubmitCheck}
              disabled={answeredCount < totalQuestions || isSaving}
              className="min-h-[2.25rem] px-4 py-1.5 rounded-md bg-[#00D4AA] hover:bg-[#00B894] disabled:opacity-40 text-[#050505] text-xs font-semibold tracking-wide transition-colors duration-150"
            >
              {isSaving ? 'Saving…' : 'Check Answers'}
            </button>
            {submitted && (
              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  setSubmitted(false);
                }}
                className="min-h-[2.25rem] px-3 py-1.5 rounded-md bg-[#141414] border border-white/[0.12] hover:border-white/[0.24] text-xs font-medium text-[#E2E6EC] flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Try Again</span>
              </button>
            )}
          </div>

          {submitted && (
            <span className="font-studio-mono tabular-nums text-xs text-[#A1A9B7]">
              Score: <strong className="text-[#F8FAFC]">{correctCount}/{totalQuestions}</strong> ({percent}%)
            </span>
          )}
        </div>

        {/* Calm <80% Solo Remediation Loop (Soft-Gated — Never Locks Navigation) */}
        {needsRemediation && (
          <div
            role="status"
            className="p-4 rounded-md bg-[#FF6B35]/[0.05] border border-[#FF6B35]/30 border-l-2 border-l-[#FF6B35] space-y-2.5"
          >
            <div className="flex items-center gap-2 text-[#FF6B35] text-[0.875rem] font-semibold">
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Quick Solo Review (Optional: you can retry or keep exploring freely)</span>
            </div>
            <ScannableMarkdown variant="lesson">{parsedRemediation}</ScannableMarkdown>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {onReviewGraph && (
                <button
                  type="button"
                  onClick={onReviewGraph}
                  className="px-3 py-1.5 rounded-md bg-[#141414] border border-white/[0.12] hover:border-[#00D4AA]/40 text-xs text-[#F8FAFC] transition-colors"
                >
                  Revisit Interactive Graph
                </button>
              )}
              <button
                type="button"
                onClick={() => askTutorForQuestion(config.questions[0], 0)}
                className="px-3 py-1.5 rounded-md bg-[#00D4AA]/12 border border-[#00D4AA]/35 text-xs text-[#00D4AA] hover:bg-[#00D4AA]/20 transition-colors"
              >
                Walk Through with AI Tutor
              </button>
            </div>
          </div>
        )}

        {/* Calm Completion Banner (>=80%) */}
        {passed && (
          <div
            role="status"
            className="p-3.5 rounded-md bg-[#22C55E]/[0.08] border border-[#22C55E]/30 flex items-center justify-between gap-3 text-[0.875rem] text-[#D1FAE5]"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" aria-hidden="true" />
              <span>Block complete: progress saved quietly (+{block?.xp_value || 25} XP).</span>
            </div>
          </div>
        )}

        {/* Optional 1-Line Reflection (ADR-0003) */}
        <form
          onSubmit={handleSaveReflection}
          className="pt-4 border-t border-white/[0.08] space-y-2"
        >
          <label
            htmlFor={`reflection-${block?.id || blockIndex}`}
            className="block text-[0.8125rem] font-medium text-[#FFFFFF]"
          >
            Optional 1-Line Reflection:{' '}
            <span className="text-[#C8CDD5] font-normal">
              <ScannableMarkdown variant="lesson" inline>{reflectionLabel}</ScannableMarkdown>
            </span>
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`reflection-${block?.id || blockIndex}`}
              type="text"
              maxLength={500}
              value={reflectionText}
              onChange={(e) => {
                setReflectionSaved(false);
                setReflectionText(e.target.value);
              }}
              placeholder="Write one concise sentence in your own words…"
              className="flex-1 min-w-0 min-h-[2.25rem] px-3 py-1.5 rounded-md bg-[#050505] border border-white/[0.12] focus:border-[#00D4AA]/55 text-[0.875rem] text-[#F8FAFC] placeholder:text-[#8F97A5] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!reflectionText.trim() || isSaving}
              className="min-h-[2.25rem] px-3 py-1.5 rounded-md bg-[#141414] border border-white/[0.12] hover:border-[#00D4AA]/40 disabled:opacity-40 text-xs font-medium text-[#F8FAFC] flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Save className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
              <span>{reflectionSaved ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
