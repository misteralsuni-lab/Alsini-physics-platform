import React from 'react';
import { Check, FlaskConical, FileSpreadsheet, CheckSquare } from 'lucide-react';

/**
 * Variant C Horizontal Chapter Block Stepper — positioned directly beneath
 * the active chapter title. Steps cleanly across Learning Blocks + Practical +
 * Worksheet + Quiz inside the chapter.
 *
 * Student Mode: clean words only (zero spec numbers or technical badges).
 * Teacher/Dev Mode: reveals Edexcel spec codes per step.
 */
export default function ChapterTopStepper({
  chapterTitle,
  blocks = [],
  activeSection = 'lessons',
  activeBlockId = null,
  completedBlockIds = [],
  onSelectBlock,
  onSelectSection,
  isTeacherMode = false,
  progressSummary = null,
}) {
  const completedSet = new Set(completedBlockIds);

  const surfaceSteps = [
    { id: 'practicals', label: 'Practical', icon: FlaskConical, specBadge: '1.5' },
    { id: 'worksheets', label: 'Worksheet', icon: FileSpreadsheet, specBadge: 'PDF' },
    { id: 'quiz', label: 'Quiz', icon: CheckSquare, specBadge: 'MCQ' },
  ];

  return (
    <div className="shrink-0 bg-[#0A0A0A] border-b border-white/[0.08] px-4 sm:px-6 pt-3 pb-2.5 select-none">
      {/* Chapter title & quiet progress row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <h1 className="font-studio-display text-[15px] sm:text-base font-semibold tracking-tight text-[#F5F5F5] truncate">
          {chapterTitle || 'Chapter Workspace'}
        </h1>

        {progressSummary && (
          <div className="flex items-center gap-2 text-[11.5px] font-studio-mono tabular-nums text-[#8A8F98]">
            <span>
              <strong className="font-medium text-[#F5F5F5]">
                {progressSummary.completedBlocks}
              </strong>
              /{progressSummary.totalBlocks} completed
            </span>
            <span className="text-white/15">·</span>
            <span className="text-[#00D4AA]">{progressSummary.totalXp} XP</span>
          </div>
        )}
      </div>

      {/* Horizontal Stepper Strip */}
      <div
        role="tablist"
        aria-label="Chapter learning sequence"
        className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin pb-0.5"
      >
        {blocks.map((block, index) => {
          const isActive = activeSection === 'lessons' && activeBlockId === block.id;
          const isDone = completedSet.has(block.id);
          const cleanTitle = block.shortTitle || block.title;
          const specText = Array.isArray(block.spec_refs) && block.spec_refs.length > 0
            ? block.spec_refs.join('–')
            : null;

          return (
            <button
              key={block.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectBlock?.(block)}
              className={[
                'h-7 px-2.5 rounded-md border text-[12px] font-medium flex items-center gap-2 whitespace-nowrap transition-all duration-150 ease-out focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60',
                isActive
                  ? 'bg-[#141414] text-[#F5F5F5] border-[#00D4AA]/40'
                  : 'bg-[#0D0D0D] text-[#9CA3AF] border-white/[0.06] hover:text-[#F5F5F5] hover:bg-[#141414] hover:border-white/[0.12]',
              ].join(' ')}
            >
              <span
                className={[
                  'w-4 h-4 rounded flex items-center justify-center text-[10px] font-studio-mono shrink-0 border',
                  isDone
                    ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]'
                    : isActive
                      ? 'bg-[#00D4AA]/15 border-[#00D4AA]/50 text-[#00D4AA]'
                      : 'bg-[#050505] border-white/[0.08] text-[#6B7280]',
                ].join(' ')}
              >
                {isDone ? <Check className="w-2.5 h-2.5" strokeWidth={2.5} /> : index + 1}
              </span>
              <span className="truncate max-w-[180px]">{cleanTitle}</span>
              {isTeacherMode && specText && (
                <span className="font-studio-mono tabular-nums text-[10px] text-[#00D4AA] bg-[#00D4AA]/[0.08] px-1 py-0.5 rounded">
                  {specText}
                </span>
              )}
            </button>
          );
        })}

        {blocks.length > 0 && (
          <span className="w-px h-4 bg-white/[0.1] mx-1 shrink-0" aria-hidden="true" />
        )}

        {surfaceSteps.map((step) => {
          const Icon = step.icon;
          const isActive = activeSection === step.id;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectSection?.(step.id)}
              className={[
                'h-7 px-2.5 rounded-md border text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 ease-out focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60',
                isActive
                  ? 'bg-[#141414] text-[#F5F5F5] border-[#00D4AA]/40'
                  : 'bg-transparent text-[#8A8F98] border-transparent hover:text-[#F5F5F5] hover:bg-[#141414] hover:border-white/[0.08]',
              ].join(' ')}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#00D4AA]' : 'text-[#6B7280]'}`}
                strokeWidth={1.5}
              />
              <span>{step.label}</span>
              {isTeacherMode && step.specBadge && (
                <span className="font-studio-mono text-[10px] text-[#6B7280]">
                  {step.specBadge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
