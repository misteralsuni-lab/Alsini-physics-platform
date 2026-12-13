import React from 'react';
import { CheckCircle, AlertTriangle } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  formatQuizExplanationForMode,
  shouldRenderQuizProvenance,
} from '../lib/chapter1QuizLogic';

export function QuizFeedbackCard({ result, isTeacherMode = false }) {
  if (!result) return null;

  const isFullMarks = !result.isError && result.marks_awarded >= result.total_marks;
  const showProvenance = shouldRenderQuizProvenance(isTeacherMode);

  return (
    <section
      aria-label="Examiner feedback"
      className="bg-[#111] border border-white/10 rounded-2xl overflow-hidden shadow-lg mb-5"
    >
      <div className="bg-[#070707] px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {isFullMarks ? (
            <CheckCircle className="w-5 h-5 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-400" />
          )}
          <h3 className="text-sm font-medium text-white">
            {result.isError ? 'Grading Unavailable' : 'Examiner Feedback'}
          </h3>
        </div>
        <div className="text-lg font-bold font-mono">
          <span className={isFullMarks ? 'text-emerald-400' : 'text-amber-400'}>
            {result.marks_awarded}
          </span>
          <span className="text-gray-500">/{result.total_marks}</span>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {Array.isArray(result.criteria_breakdown) && result.criteria_breakdown.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {result.criteria_breakdown.map((c) => (
              <span
                key={c.criterion_id}
                className={`text-xs font-mono px-2.5 py-1 rounded-md border ${
                  c.awarded
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-gray-400'
                }`}
              >
                {c.criterion_id}: {c.awarded ? `+${c.marks}` : '0'}
              </span>
            ))}
          </div>
        )}

        <div className="text-gray-200 leading-relaxed text-sm prose prose-invert prose-emerald max-w-none">
          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
            {formatQuizExplanationForMode(result.explanation, isTeacherMode)}
          </ReactMarkdown>
        </div>

        {result.model_solution && (
          <details className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3.5">
            <summary className="cursor-pointer text-xs font-medium text-emerald-300">
              View Edexcel Model Solution
            </summary>
            <div className="mt-3 text-sm text-gray-300 prose prose-invert prose-emerald max-w-none">
              <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                {formatQuizExplanationForMode(result.model_solution, isTeacherMode)}
              </ReactMarkdown>
            </div>
          </details>
        )}

        {showProvenance && (
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2 text-[11px] font-mono text-gray-400">
            <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">
              mode: {result.grading_mode || 'deterministic'}
            </span>
            {result.model_used && (
              <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">
                model: {result.model_used}
              </span>
            )}
            {Array.isArray(result.sources) &&
              result.sources.map((src, i) => (
                <span
                  key={src.chunk_id || i}
                  className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-sky-300"
                >
                  {src.citation_label || src.chunk_type}
                </span>
              ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default QuizFeedbackCard;
