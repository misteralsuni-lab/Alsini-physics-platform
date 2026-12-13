import React from 'react';
import { FlaskConical, Sparkles, Clock } from 'lucide-react';
import ScannableMarkdown from './ScannableMarkdown';
import { buildSafeInteractiveState } from '../../lib/kinematicsMath';
import {
  cleanStudentHeading,
  formatStudentOrTeacherText,
  buildPracticalMethodsForView,
} from '../../lib/studentModeText';

/**
 * Clean Practical Guide surface for Chapter 1 (Spec 1.5).
 * Student Mode presents strict Spec 1.5 ramp, toy car, metre ruler, and
 * stopwatch / light gates guidance with zero Unit 3 frequency/Hz overload.
 * Any technical ticker-timer notes stay strictly inside Teacher / Dev Mode.
 */
export default function PracticalGuideView({
  practicalResource = null,
  chapterTitle = 'Movement and Position',
  isTeacherMode = false,
  onSyncTutor,
  hideMilestoneNotice = false,
}) {
  const content = practicalResource?.content || null;
  const rawMethods = Array.isArray(content?.methods) ? content.methods : [];
  const methods = buildPracticalMethodsForView(rawMethods, isTeacherMode);

  const handleDiscussPractical = () => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      mode: 'lesson',
      specRefs: ['1.5'],
      formulaRef: 'ch1.average_speed',
    });
    onSyncTutor(telemetry, {
      label: 'Motion Investigation Practical',
      teacherLabel: 'Spec 1.5 Practical Guide · PRC-1.5',
      detail: isTeacherMode
        // eslint-disable-next-line eduvle/no-adr0005-leaks -- Teacher/Dev Mode only (ADR-0005)
        ? 'Investigating the motion of everyday objects (ramp, trolley, stopwatch / light gates, and optional ticker-timer notes).'
        : 'Investigating the motion of everyday objects (ramp, toy car, metre ruler, and stopwatch / light gates).',
      formulaRef: 'ch1.average_speed',
      specRef: '1.5',
      suggestedPrompt:
        'How can I improve accuracy when measuring the speed of a toy car rolling down a ramp?',
    });
  };

  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-6 pb-20 space-y-6">
      <header className="pb-5 border-b border-white/[0.08] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-studio-mono text-[0.75rem] uppercase tracking-wider font-semibold text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-2 py-0.5 rounded flex items-center gap-1.5">
              <FlaskConical className="w-3 h-3" aria-hidden="true" />
              <span>Practical Guide</span>
            </span>
            {isTeacherMode && (
              <span className="font-studio-mono text-[11px] text-[#FF6B35] bg-[#FF6B35]/10 border border-[#FF6B35]/30 px-2 py-0.5 rounded">
                Spec 1.5 · PRC-1.5
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleDiscussPractical}
            className="min-h-[1.75rem] px-2.5 py-1 rounded-md bg-[#00D4AA]/12 border border-[#00D4AA]/35 hover:bg-[#00D4AA]/20 text-[#00D4AA] text-[0.75rem] font-medium flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ask Tutor about Method</span>
          </button>
        </div>

        <h2 className="font-studio-display text-[1.375rem] font-bold text-[#FFFFFF]">
          {isTeacherMode
            ? content?.title || `Investigating Motion: ${chapterTitle}`
            : cleanStudentHeading(content?.title || `Investigating Motion: ${chapterTitle}`)}
        </h2>
        <p className="text-[0.96875rem] text-[#C8CDD5] leading-7">
          {formatStudentOrTeacherText(
            content?.spec_statement ||
              'Investigate the motion of everyday objects such as toy cars, trolleys, or tennis balls using repeatable distance and time measurements.',
            isTeacherMode
          )}
        </p>
      </header>

      {/* Upcoming Simulation Milestone Notice (for non-Ch.1 chapters without an interactive lab yet) */}
      {!hideMilestoneNotice && (
        <div className="p-4 rounded-lg bg-[#0D0D0D] border border-[#6C5CE7]/35 flex items-start gap-3">
          <Clock className="w-4 h-4 text-[#A79BFF] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
          <div className="space-y-1 text-[0.875rem] text-[#C8CDD5]">
            <div className="font-semibold text-[#FFFFFF]">
              Interactive Virtual Bench Lab: Coming Soon for This Chapter
            </div>
            <p className="text-[#C8CDD5] leading-relaxed">
              Use the step-by-step experimental guide below and ask the AI Tutor about controlling variables, avoiding parallax error, and improving measurement accuracy.
            </p>
          </div>
        </div>
      )}

      {/* Methods from Supabase Practical Resource or Clean Spec 1.5 Fallback */}
      {methods.length > 0 ? (
        <div className="space-y-4">
          {methods.map((method, idx) => (
            <section
              key={`${method.name}-${idx}`}
              className="bg-[#0D0D0D] border border-[#24262B] rounded-lg p-5 sm:p-6 space-y-4"
            >
              <h3 className="font-studio-display text-[1.25rem] font-bold tracking-tight text-[#FFFFFF]">
                {isTeacherMode ? method.name : cleanStudentHeading(method.name)}
              </h3>
              {method.summary && (
                <ScannableMarkdown variant="lesson" headingOffset={1}>
                  {formatStudentOrTeacherText(method.summary, isTeacherMode)}
                </ScannableMarkdown>
              )}
              {Array.isArray(method.procedure_steps) && method.procedure_steps.length > 0 && (
                <div className="space-y-2.5">
                  <div className="font-studio-mono text-[0.75rem] uppercase tracking-wider font-semibold text-[#00D4AA]">
                    Procedure
                  </div>
                  <ol role="list" className="space-y-2.5 list-none">
                    {method.procedure_steps.map((step, sIdx) => (
                      <li
                        key={sIdx}
                        className="flex items-start gap-3 px-3.5 py-2.5 rounded-md bg-[#0A0A0A] border border-white/[0.08]"
                      >
                        <span className="font-studio-mono tabular-nums text-[0.75rem] font-semibold text-[#00D4AA] bg-[#141414] border border-[#00D4AA]/30 min-w-[1.5rem] min-h-[1.5rem] rounded flex items-center justify-center shrink-0 mt-0.5">
                          {sIdx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <ScannableMarkdown variant="lesson">
                            {formatStudentOrTeacherText(step, isTeacherMode)}
                          </ScannableMarkdown>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {Array.isArray(method.accuracy_notes) && method.accuracy_notes.length > 0 && (
                <div className="p-4 rounded-md bg-[#FF6B35]/[0.05] border border-[#FF6B35]/25 border-l-2 border-l-[#FF6B35] space-y-2.5">
                  <div className="font-studio-mono text-[0.75rem] uppercase tracking-wider font-semibold text-[#FF6B35]">
                    Accuracy &amp; Control Tips
                  </div>
                  <ul role="list" className="space-y-2.5 list-none">
                    {method.accuracy_notes.map((note, nIdx) => (
                      <li key={nIdx} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-full bg-[#FF6B35] shrink-0 mt-2.5"
                        />
                        <div className="min-w-0 flex-1">
                          <ScannableMarkdown variant="lesson">
                            {formatStudentOrTeacherText(note, isTeacherMode)}
                          </ScannableMarkdown>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ))}
        </div>
      ) : isTeacherMode && practicalResource?.content_markdown ? (
        <div className="bg-[#0D0D0D] border border-[#24262B] rounded-lg p-5 sm:p-6">
          <ScannableMarkdown variant="lesson" headingOffset={1}>
            {formatStudentOrTeacherText(practicalResource.content_markdown, isTeacherMode)}
          </ScannableMarkdown>
        </div>
      ) : (
        <div className="bg-[#0D0D0D] border border-[#24262B] rounded-lg p-5 sm:p-6 space-y-3 text-[0.96875rem] text-[#C8CDD5]">
          <h3 className="font-studio-display text-[1.25rem] font-bold text-[#FFFFFF]">
            Core Experimental Method
          </h3>
          <ol role="list" className="space-y-2.5 list-none">
            {[
              'Release the toy car or trolley from rest at the exact same marked line (no push), and start/stop the stopwatch consistently as the front of the car crosses each mark.',
              'Measure the distance between the two marks with a metre ruler read at eye level to avoid parallax error.',
              'Repeat the timing at least 3 times, discard any anomalies, and calculate the mean time (or use light gates to remove human reaction-time error).',
            ].map((stepText, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 px-3.5 py-2.5 rounded-md bg-[#0A0A0A] border border-white/[0.08]"
              >
                <span className="font-studio-mono tabular-nums text-[0.75rem] font-semibold text-[#00D4AA] bg-[#141414] border border-[#00D4AA]/30 min-w-[1.5rem] min-h-[1.5rem] rounded flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="leading-7">{stepText}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
