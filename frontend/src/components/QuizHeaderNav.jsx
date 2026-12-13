import React from 'react';

const BLOCK_FILTERS = [
  { id: 'all', label: 'All Blocks' },
  { id: 1, label: 'Block 1' },
  { id: 2, label: 'Block 2' },
  { id: 3, label: 'Block 3' },
  { id: 4, label: 'Block 4' },
];

const TYPE_FILTERS = [
  { id: 'all', label: 'All Types' },
  { id: 'mcq', label: 'MCQ' },
  { id: 'calculation', label: 'Calculation' },
  { id: 'written', label: 'Written / Practical' },
];

export function QuizHeaderNav({
  mastery,
  blockFilter,
  typeFilter,
  onBlockFilterChange,
  onTypeFilterChange,
  filteredQuestions,
  activeQuestionId,
  resultsByQid,
  onSelectQuestion,
}) {
  return (
    <>
      <div className="bg-[#111] border border-white/10 rounded-2xl p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-medium text-white">Chapter 1 Exam Quiz</h1>
          <p className="text-xs text-gray-400">
            Untimed Edexcel IGCSE practice across Blocks 1 to 4 (Specs 1.3 to 1.10)
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-gray-300">
            {mastery.answeredQuestions}/{mastery.totalQuestions} Attempted
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
            {mastery.earnedMarks}/{mastery.totalAvailableMarks} Marks ({mastery.masteryPercent}%)
          </span>
        </div>
      </div>

      <div className="mb-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {BLOCK_FILTERS.map((f) => (
            <button
              key={String(f.id)}
              type="button"
              onClick={() => onBlockFilterChange(f.id)}
              className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                blockFilter === f.id
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#111] border-white/10 text-gray-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
          <span className="text-white/15">|</span>
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onTypeFilterChange(f.id)}
              className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                typeFilter === f.id
                  ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                  : 'bg-[#111] border-white/10 text-gray-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <nav aria-label="Quiz questions" className="flex flex-wrap gap-1.5">
          {filteredQuestions.map((q) => {
            const res = resultsByQid[q.question_id];
            const isSelected = activeQuestionId === q.question_id;
            const isFull = res && !res.isError && res.marks_awarded >= (res.total_marks || q.max_score);
            const hasPartial = res && !res.isError && res.marks_awarded < (res.total_marks || q.max_score);
            return (
              <button
                key={q.question_id}
                type="button"
                aria-current={isSelected ? 'step' : undefined}
                onClick={() => onSelectQuestion(q.question_id)}
                className={`h-8 min-w-[2.4rem] px-2 rounded-lg text-xs font-mono border transition-all ${
                  isSelected
                    ? 'bg-emerald-500/25 border-emerald-400 text-white font-semibold'
                    : isFull
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : hasPartial
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                        : 'bg-[#111] border-white/10 text-gray-400 hover:text-white'
                }`}
              >
                Q{q.question_index}
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
}

export default QuizHeaderNav;
