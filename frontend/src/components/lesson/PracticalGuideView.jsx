import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { FlaskConical, Sparkles, Clock } from 'lucide-react';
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
            <span className="font-studio-mono text-[11px] uppercase tracking-[0.06em] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-2 py-0.5 rounded flex items-center gap-1.5">
              <FlaskConical className="w-3 h-3" />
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
            className="h-7 px-2.5 rounded-md bg-[#00D4AA]/12 border border-[#00D4AA]/35 hover:bg-[#00D4AA]/20 text-[#00D4AA] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask Tutor about Method</span>
          </button>
        </div>

        <h2 className="font-studio-display text-2xl font-semibold text-[#F5F5F5]">
          {isTeacherMode
            ? content?.title || `Investigating Motion — ${chapterTitle}`
            : cleanStudentHeading(content?.title || `Investigating Motion — ${chapterTitle}`)}
        </h2>
        <p className="text-[14px] text-[#9CA3AF] leading-relaxed">
          {formatStudentOrTeacherText(
            content?.spec_statement ||
              'Investigate the motion of everyday objects such as toy cars, trolleys, or tennis balls using repeatable distance and time measurements.',
            isTeacherMode
          )}
        </p>
      </header>

      {/* Upcoming Simulation Milestone Notice (Issue #15 deferral) */}
      <div className="p-4 rounded-lg bg-[#0D0D0D] border border-[#6C5CE7]/30 flex items-start gap-3">
        <Clock className="w-4 h-4 text-[#A79BFF] shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
        <div className="space-y-1 text-[13px] text-[#D1D5DB]">
          <div className="font-medium text-[#F5F5F5]">
            Interactive 3D Ramp, Toy Car &amp; Light Gates Lab — Next Milestone
          </div>
          <p className="text-[#9CA3AF] leading-relaxed">
            Use the step-by-step experimental guide below and ask the AI Tutor about controlling variables, avoiding parallax error with a metre ruler, and reducing reaction-time error using light gates. The interactive virtual bench lab arrives in the next release.
          </p>
        </div>
      </div>

      {/* Methods from Supabase Practical Resource or Clean Spec 1.5 Fallback */}
      {methods.length > 0 ? (
        <div className="space-y-4">
          {methods.map((method, idx) => (
            <section
              key={`${method.name}-${idx}`}
              className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-5 space-y-3"
            >
              <h3 className="font-studio-display text-[16px] font-medium text-[#F5F5F5]">
                {isTeacherMode ? method.name : cleanStudentHeading(method.name)}
              </h3>
              {method.summary && (
                <div className="text-[14px] text-[#D1D5DB] leading-relaxed prose prose-invert prose-sm max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {formatStudentOrTeacherText(method.summary, isTeacherMode)}
                  </ReactMarkdown>
                </div>
              )}
              {Array.isArray(method.procedure_steps) && method.procedure_steps.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#00D4AA]">
                    Procedure
                  </div>
                  <ul className="space-y-1.5 text-[13.5px] text-[#D1D5DB] list-disc pl-5">
                    {method.procedure_steps.map((step, sIdx) => (
                      <li key={sIdx}>
                        <ReactMarkdown
                          components={{ p: ({ children }) => <span>{children}</span> }}
                          remarkPlugins={[remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                        >
                          {formatStudentOrTeacherText(step, isTeacherMode)}
                        </ReactMarkdown>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {Array.isArray(method.accuracy_notes) && method.accuracy_notes.length > 0 && (
                <div className="p-3 rounded-md bg-[#050505] border border-[#FF6B35]/25 space-y-1">
                  <div className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#FF6B35]">
                    Accuracy &amp; Control Tips
                  </div>
                  <ul className="space-y-1 text-[13px] text-[#D1D5DB] list-disc pl-4">
                    {method.accuracy_notes.map((note, nIdx) => (
                      <li key={nIdx}>
                        <ReactMarkdown
                          components={{ p: ({ children }) => <span>{children}</span> }}
                          remarkPlugins={[remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                        >
                          {formatStudentOrTeacherText(note, isTeacherMode)}
                        </ReactMarkdown>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ))}
        </div>
      ) : isTeacherMode && practicalResource?.content_markdown ? (
        <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-5 prose prose-invert prose-sm max-w-none">
          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
            {formatStudentOrTeacherText(practicalResource.content_markdown, isTeacherMode)}
          </ReactMarkdown>
        </div>
      ) : (
        <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg p-5 space-y-3 text-[14px] text-[#D1D5DB]">
          <h3 className="font-studio-display text-[16px] font-medium text-[#F5F5F5]">
            Core Experimental Method
          </h3>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Release the toy car or trolley from rest at the exact same marked line (no push), and start/stop the stopwatch consistently as the front of the car crosses each mark.</li>
            <li>Measure the distance between the two marks with a metre ruler read at eye level to avoid parallax error.</li>
            <li>Repeat the timing at least 3 times, discard any anomalies, and calculate the mean time (or use light gates to remove human reaction-time error).</li>
          </ul>
        </div>
      )}
    </div>
  );
}
