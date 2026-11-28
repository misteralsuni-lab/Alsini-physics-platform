import React, { useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import FoundationDemos from './FoundationDemos';
import InteractiveKinematicsGraph from './InteractiveKinematicsGraph';
import FormulaTriangleScaffold from './FormulaTriangleScaffold';
import BlockSelfCheck from './BlockSelfCheck';
import { buildSafeInteractiveState } from '../../lib/kinematicsMath';

const STAGE_LABELS = [
  { id: 'stage-1', num: '1', label: 'Foundation' },
  { id: 'stage-2', num: '2', label: 'Interactive Graph' },
  { id: 'stage-3', num: '3', label: 'Guided Modelling' },
  { id: 'stage-4', num: '4', label: 'Self-Check' },
];

const BLOCK_GUIDED_EXAMPLES = {
  1: [
    {
      stage: 'I Do · Worked Model',
      title: 'Calculating Average Speed',
      formulaRef: 'ch1.average_speed',
      prompt: 'A runner covers $100\\text{ m}$ in $12.5\\text{ s}$. Calculate the runner’s average speed.',
      steps: [
        'List known values: $s = 100\\text{ m}$, $t = 12.5\\text{ s}$.',
        'Write the equation using a stacked fraction: $v = \\dfrac{s}{t}$.',
        'Substitute with units: $v = \\dfrac{100\\text{ m}}{12.5\\text{ s}} = 8.0\\text{ m/s}$.',
      ],
    },
    {
      stage: 'We Do · Guided Walkthrough',
      title: 'Reading Gradient from a Distance-Time Graph',
      formulaRef: 'ch1.dt_gradient',
      prompt: 'Between $t = 7.0\\text{ s}$ and $t = 10.0\\text{ s}$ on the graph above, distance rises from $6.0\\text{ m}$ to $12.0\\text{ m}$. Find the speed.',
      steps: [
        'Find the vertical change: $\\Delta d = 12.0 - 6.0 = 6.0\\text{ m}$.',
        'Find the horizontal time interval: $\\Delta t = 10.0 - 7.0 = 3.0\\text{ s}$.',
        'Compute the gradient: $v = \\dfrac{\\Delta d}{\\Delta t} = \\dfrac{6.0\\text{ m}}{3.0\\text{ s}} = 2.0\\text{ m/s}$.',
      ],
    },
  ],
  2: [
    {
      stage: 'I Do · Worked Model',
      title: 'Calculating Acceleration from Velocity Change',
      formulaRef: 'ch1.acceleration',
      prompt: 'A ball accelerates down a ramp from $u = 1.0\\text{ m/s}$ to $v = 6.0\\text{ m/s}$ in $t = 2.5\\text{ s}$.',
      steps: [
        'List known values: $u = 1.0\\text{ m/s}$, $v = 6.0\\text{ m/s}$, $t = 2.5\\text{ s}$.',
        'State the formula: $a = \\dfrac{v - u}{t}$.',
        'Substitute: $a = \\dfrac{6.0 - 1.0}{2.5} = \\dfrac{5.0}{2.5} = 2.0\\text{ m/s}^2$.',
      ],
    },
    {
      stage: 'We Do · Rearranging for Time',
      title: 'Finding Time Taken to Accelerate',
      formulaRef: 'ch1.acceleration',
      prompt: 'A trolley accelerates at $2.0\\text{ m/s}^2$ from rest ($u = 0$) to $8.0\\text{ m/s}$. How long does this take?',
      steps: [
        'Rearrange $a = \\dfrac{v - u}{t}$ (or tap $t$ on the formula triangle below): $t = \\dfrac{v - u}{a}$.',
        'Substitute: $t = \\dfrac{8.0 - 0}{2.0} = 4.0\\text{ s}$.',
      ],
    },
  ],
  3: [
    {
      stage: 'I Do · Worked Model',
      title: 'Gradient & Area on a Velocity-Time Graph',
      formulaRef: 'ch1.vt_area',
      prompt: 'A cyclist speeds up uniformly from $0$ to $8.0\\text{ m/s}$ in $4.0\\text{ s}$, then cruises at $8.0\\text{ m/s}$ for another $4.0\\text{ s}$. Find total distance.',
      steps: [
        'Split the area under the $v$-$t$ graph into a triangle ($0$–$4\\text{ s}$) and a rectangle ($4$–$8\\text{ s}$).',
        'Triangle area: $s_1 = \\dfrac{1}{2} \\times 4.0 \\times 8.0 = 16\\text{ m}$.',
        'Rectangle area: $s_2 = 4.0 \\times 8.0 = 32\\text{ m}$.',
        'Total distance: $s = 16 + 32 = 48\\text{ m}$.',
      ],
    },
    {
      stage: 'We Do · Guided Walkthrough',
      title: 'Acceleration from v-t Gradient',
      formulaRef: 'ch1.vt_gradient',
      prompt: 'During the final braking phase ($8.0\\text{ s}$ to $10.0\\text{ s}$), velocity drops from $8.0\\text{ m/s}$ to $0\\text{ m/s}$.',
      steps: [
        'Calculate change in velocity: $\\Delta v = 0 - 8.0 = -8.0\\text{ m/s}$.',
        'Divide by time taken: $a = \\dfrac{-8.0}{2.0} = -4.0\\text{ m/s}^2$ (negative sign indicates deceleration).',
      ],
    },
  ],
  4: [
    {
      stage: 'I Do · Worked Model',
      title: 'Applying the Uniform Acceleration Equation',
      formulaRef: 'ch1.uniform_acceleration',
      prompt: 'A cyclist accelerates uniformly from $4.0\\text{ m/s}$ to $12.0\\text{ m/s}$ over a distance of $80\\text{ m}$. Calculate her acceleration.',
      steps: [
        'List knowns before substituting: $u = 4.0\\text{ m/s}$, $v = 12.0\\text{ m/s}$, $s = 80\\text{ m}$, $a = \\text{?}$ (no $t$).',
        'State the equation: $v^2 = u^2 + (2 \\times a \\times s)$.',
        'Substitute: $12.0^2 = 4.0^2 + (2 \\times a \\times 80) \\Rightarrow 144 = 16 + 160a$.',
        'Rearrange and solve: $a = \\dfrac{144 - 16}{160} = \\dfrac{128}{160} = 0.80\\text{ m/s}^2$.',
      ],
    },
  ],
};

function cleanStudentHeading(text) {
  if (!text) return '';
  // Strip parenthetical spec numbers like "(1.3, 1.4)" when rendering in clean Student Mode
  return String(text).replace(/\s*\(\s*\d+\.\d+(?:[\s,–-]+\d+\.\d+)*\s*\)/g, '').trim();
}

export default function LearningBlockPlayer({
  blocks = [],
  activeBlock,
  progressByBlockId = {},
  isTeacherMode = false,
  onSelectBlock,
  onSaveProgress,
  onSyncTutor,
}) {
  const stageRefs = useRef({});

  if (!activeBlock) {
    return (
      <div className="max-w-[780px] mx-auto px-6 py-12 text-center space-y-2">
        <p className="font-studio-display text-lg text-[#F5F5F5]">
          Interactive lessons for this chapter are being prepared.
        </p>
        <p className="text-[14px] text-[#9CA3AF]">
          Switch to the Worksheet or Quiz tab above, or open Chapter 1: Movement and Position to explore the full interactive lesson.
        </p>
      </div>
    );
  }

  const blockIndex = activeBlock.block_index || 1;
  const progressRow = progressByBlockId[activeBlock.id] || null;
  const isCompleted = Boolean(progressRow?.is_completed);
  const currentIdx = blocks.findIndex((b) => b.id === activeBlock.id);
  const prevBlock = currentIdx > 0 ? blocks[currentIdx - 1] : null;
  const nextBlock = currentIdx >= 0 && currentIdx < blocks.length - 1 ? blocks[currentIdx + 1] : null;

  const foundationMd = activeBlock.metadata?.foundation || '';
  const vocabList = Array.isArray(activeBlock.metadata?.vocabulary)
    ? activeBlock.metadata.vocabulary
    : [];
  const examinerAlerts = Array.isArray(activeBlock.examiner_alerts)
    ? activeBlock.examiner_alerts
    : [];
  const guidedModels = BLOCK_GUIDED_EXAMPLES[blockIndex] || BLOCK_GUIDED_EXAMPLES[1];
  const showTriangleVariant = blockIndex === 1 ? 'speed' : blockIndex === 2 ? 'acceleration' : null;

  const scrollToStage = (stageId) => {
    stageRefs.current[stageId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const askTutorAboutModel = (example) => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      blockId: activeBlock.id,
      blockSlug: activeBlock.slug,
      specRefs: activeBlock.spec_refs || [],
      mode: 'lesson',
      formulaRef: example.formulaRef,
    });
    onSyncTutor(telemetry, {
      label: example.title,
      teacherLabel: `${example.title} · Spec ${(activeBlock.spec_refs || []).join('–')}`,
      detail: 'Guided worked example step-by-step support.',
      formulaRef: example.formulaRef,
      specRef: (activeBlock.spec_refs || []).join('–'),
      suggestedPrompt: `Walk me through the steps for "${example.title}" without skipping how the units work.`,
    });
  };

  const askTutorAboutExaminerAlert = (alert) => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      blockId: activeBlock.id,
      blockSlug: activeBlock.slug,
      specRefs: alert.spec_refs || activeBlock.spec_refs || [],
      mode: 'lesson',
    });
    onSyncTutor(telemetry, {
      label: 'Examiner Tip',
      teacherLabel: `Examiner Alert · ${alert.alert_id || 'EXM'} · ${alert.source_citation || ''}`,
      detail: alert.verbatim_text,
      specRef: (alert.spec_refs || []).join(', '),
      suggestedPrompt: 'How can I make sure I earn full method marks on exam questions like this?',
    });
  };

  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-6 pb-20 space-y-6">
      {/* Block Header */}
      <header className="pb-5 border-b border-white/[0.08] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-studio-mono text-[11px] uppercase tracking-[0.06em] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/25 px-2 py-0.5 rounded">
              Part {blockIndex} of {blocks.length || 4}
            </span>

            {/* Spec codes & provenance appear ONLY in Teacher/Dev Mode */}
            {isTeacherMode && Array.isArray(activeBlock.spec_refs) && activeBlock.spec_refs.length > 0 && (
              <span className="font-studio-mono tabular-nums text-[11px] text-[#FF6B35] bg-[#FF6B35]/10 border border-[#FF6B35]/30 px-2 py-0.5 rounded">
                Spec {activeBlock.spec_refs.join(', ')}
              </span>
            )}
            {isTeacherMode && activeBlock.metadata?.citation_id && (
              <span className="font-studio-mono text-[11px] text-[#9CA3AF] bg-[#0D0D0D] border border-white/[0.08] px-2 py-0.5 rounded">
                {activeBlock.metadata.citation_id}
              </span>
            )}
          </div>

          <span
            className={[
              'font-studio-mono tabular-nums text-[11px] px-2 py-0.5 rounded border flex items-center gap-1.5',
              isCompleted
                ? 'text-[#22C55E] bg-[#22C55E]/[0.08] border-[#22C55E]/25'
                : 'text-[#8A8F98] bg-[#0D0D0D] border-white/[0.08]',
            ].join(' ')}
          >
            {isCompleted && <CheckCircle2 className="w-3 h-3" />}
            <span>
              {isCompleted
                ? `Completed · +${progressRow?.xp_awarded || activeBlock.xp_value || 25} XP`
                : `${activeBlock.xp_value || 25} XP`}
            </span>
          </span>
        </div>

        <h2 className="font-studio-display text-2xl font-semibold tracking-tight text-[#F5F5F5]">
          {isTeacherMode ? activeBlock.title : cleanStudentHeading(activeBlock.title)}
        </h2>

        {/* 4-Stage Progressive Jump Strip */}
        <nav aria-label="Block stages" className="flex flex-wrap items-center gap-1.5 pt-1">
          {STAGE_LABELS.map((stage) => (
            <button
              key={stage.id}
              type="button"
              onClick={() => scrollToStage(stage.id)}
              className="h-7 px-2.5 rounded-md bg-[#0D0D0D] border border-white/[0.08] hover:border-[#00D4AA]/35 text-[12px] text-[#9CA3AF] hover:text-[#F5F5F5] flex items-center gap-1.5 transition-colors duration-150"
            >
              <span className="font-studio-mono text-[10.5px] text-[#00D4AA]">{stage.num}</span>
              <span>{stage.label}</span>
            </button>
          ))}
        </nav>
      </header>

      {/* STAGE 1: Foundation & Visual Demos */}
      <section
        ref={(el) => { stageRefs.current['stage-1'] = el; }}
        aria-label="Stage 1 Foundation"
        className="space-y-4 scroll-mt-4"
      >
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#00D4AA]" strokeWidth={1.5} />
          <h3 className="font-studio-display text-[15px] font-medium text-[#F5F5F5]">
            Stage 1 · Core Ideas First
          </h3>
        </div>

        {foundationMd ? (
          <div className="p-4 sm:p-5 rounded-lg bg-[#0D0D0D] border border-[#1F1F1F] prose prose-invert prose-sm max-w-none prose-headings:font-studio-display prose-headings:text-[#F5F5F5] prose-p:text-[#D1D5DB] prose-li:text-[#D1D5DB] prose-strong:text-[#F5F5F5]">
            <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
              {foundationMd}
            </ReactMarkdown>
          </div>
        ) : (
          <div className="p-4 sm:p-5 rounded-lg bg-[#0D0D0D] border border-[#1F1F1F] space-y-2">
            {Array.isArray(activeBlock.sections) && activeBlock.sections.length > 0 ? (
              activeBlock.sections.slice(0, 2).map((sec, idx) => (
                <div key={idx} className="space-y-1.5">
                  {sec.heading && (
                    <h4 className="font-studio-display text-[14.5px] font-medium text-[#F5F5F5]">
                      {isTeacherMode ? sec.heading : cleanStudentHeading(sec.heading)}
                    </h4>
                  )}
                  <div className="text-[14px] text-[#D1D5DB] leading-relaxed prose prose-invert prose-sm max-w-none prose-p:my-1 prose-li:my-0.5">
                    <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {sec.body}
                    </ReactMarkdown>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-[14px] text-[#D1D5DB] leading-relaxed prose prose-invert prose-sm max-w-none">
                <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {activeBlock.content_markdown}
                </ReactMarkdown>
              </div>
            )}
          </div>
        )}

        {/* Interactive Stage 1 Visual Demos on Block 1 */}
        {blockIndex === 1 && (
          <FoundationDemos block={activeBlock} onSyncTutor={onSyncTutor} />
        )}

        {/* Key Vocabulary Cards (clean wording) */}
        {vocabList.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {vocabList.map((item, idx) => (
              <div
                key={`${item.term}-${idx}`}
                className="p-3.5 rounded-md bg-[#0D0D0D] border border-[#1F1F1F] space-y-1"
              >
                <div className="font-studio-display text-[13.5px] font-medium text-[#00D4AA]">
                  <ReactMarkdown
                    components={{ p: ({ children }) => <span>{children}</span> }}
                    remarkPlugins={[remarkMath]}
                    rehypePlugins={[rehypeKatex]}
                  >
                    {item.term}
                  </ReactMarkdown>
                </div>
                <div className="text-[13px] text-[#9CA3AF] leading-relaxed">
                  <ReactMarkdown
                    components={{ p: ({ children }) => <span>{children}</span> }}
                    remarkPlugins={[remarkMath]}
                    rehypePlugins={[rehypeKatex]}
                  >
                    {item.definition}
                  </ReactMarkdown>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* STAGE 2: Linked 1D Motion + Real-Time Touchable d-t / v-t Graph */}
      <div
        ref={(el) => { stageRefs.current['stage-2'] = el; }}
        className="space-y-2 scroll-mt-4"
      >
        <p className="font-studio-mono text-[10.5px] uppercase tracking-[0.08em] text-[#00D4AA]">
          Stage 2 · Explore Live Motion &amp; Graphs
        </p>
        <InteractiveKinematicsGraph
          key={activeBlock.id}
          block={activeBlock}
          isTeacherMode={isTeacherMode}
          onSyncTutor={onSyncTutor}
        />
      </div>

      {/* STAGE 3: Guided Modelling (I Do -> We Do) + Formula Triangle + Examiner Alerts */}
      <section
        ref={(el) => { stageRefs.current['stage-3'] = el; }}
        aria-label="Stage 3 Guided Modelling"
        className="space-y-4 scroll-mt-4"
      >
        <div>
          <p className="font-studio-mono text-[10.5px] uppercase tracking-[0.08em] text-[#00D4AA]">
            Stage 3 · Guided Modelling
          </p>
          <h3 className="font-studio-display text-[16px] font-medium text-[#F5F5F5] mt-0.5">
            Step-by-Step Worked Examples
          </h3>
        </div>

        <div className="space-y-3">
          {guidedModels.map((ex, idx) => (
            <div
              key={`${ex.title}-${idx}`}
              className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[#0A0A0A] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-studio-mono text-[10.5px] uppercase tracking-[0.07em] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/20 px-1.5 py-0.5 rounded">
                    {ex.stage}
                  </span>
                  <h4 className="font-studio-display text-[14px] font-medium text-[#F5F5F5]">
                    {ex.title}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => askTutorAboutModel(ex)}
                  className="h-7 px-2 rounded-md bg-[#141414] border border-white/[0.08] hover:border-[#00D4AA]/40 text-[11.5px] text-[#9CA3AF] hover:text-[#00D4AA] flex items-center gap-1 transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Ask Tutor</span>
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div className="text-[14px] text-[#F5F5F5] leading-relaxed">
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {ex.prompt}
                  </ReactMarkdown>
                </div>
                <ol className="space-y-2 pl-0 list-none">
                  {ex.steps.map((step, sIdx) => (
                    <li
                      key={sIdx}
                      className="flex items-start gap-2.5 px-3 py-2 rounded-md bg-[#050505] border border-white/[0.06] text-[13.5px] text-[#D1D5DB]"
                    >
                      <span className="font-studio-mono text-[11px] text-[#00D4AA] shrink-0 mt-1">
                        {sIdx + 1}.
                      </span>
                      <div className="min-w-0 leading-relaxed">
                        <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                          {step}
                        </ReactMarkdown>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ))}
        </div>

        {/* Optional Formula-Triangle Scaffold for Blocks 1 & 2 */}
        {showTriangleVariant && <FormulaTriangleScaffold variant={showTriangleVariant} />}

        {/* Verbatim Examiner Alerts */}
        {examinerAlerts.length > 0 && (
          <div className="space-y-2.5">
            {examinerAlerts.map((alert, aIdx) => (
              <div
                key={alert.alert_id || aIdx}
                className="p-4 rounded-lg bg-[#0D0D0D] border border-[#FF6B35]/25 border-l-2 border-l-[#FF6B35] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#FF6B35] shrink-0" strokeWidth={1.5} />
                    <span className="font-studio-display text-[13.5px] font-medium text-[#F5F5F5]">
                      Examiner Tip
                    </span>
                    {isTeacherMode && (
                      <span className="font-studio-mono text-[10.5px] text-[#FF6B35] bg-[#FF6B35]/10 px-1.5 py-0.5 rounded">
                        {alert.alert_id} · {alert.source_citation}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => askTutorAboutExaminerAlert(alert)}
                    className="text-[11.5px] font-studio-mono text-[#9CA3AF] hover:text-[#00D4AA] transition-colors"
                  >
                    Discuss with Tutor →
                  </button>
                </div>
                <blockquote className="text-[13.5px] text-[#D1D5DB] leading-relaxed italic">
                  “{alert.verbatim_text}”
                </blockquote>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* STAGE 4: Untimed AfL Self-Check + Solo Remediation + Reflection */}
      <div ref={(el) => { stageRefs.current['stage-4'] = el; }} className="scroll-mt-4">
        <BlockSelfCheck
          block={activeBlock}
          progressRow={progressRow}
          onSaveProgress={onSaveProgress}
          onSyncTutor={onSyncTutor}
          onReviewGraph={() => scrollToStage('stage-2')}
        />
      </div>

      {/* Soft-Gated Prev / Next Block Footer */}
      <footer className="pt-4 border-t border-white/[0.08] flex items-center justify-between gap-3">
        {prevBlock ? (
          <button
            type="button"
            onClick={() => onSelectBlock?.(prevBlock)}
            className="h-9 px-3.5 rounded-md bg-[#0D0D0D] border border-white/[0.08] hover:border-white/[0.2] text-[12.5px] text-[#D1D5DB] hover:text-[#F5F5F5] flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#00D4AA]" />
            <span className="truncate max-w-[200px]">
              {isTeacherMode ? prevBlock.title : cleanStudentHeading(prevBlock.title)}
            </span>
          </button>
        ) : (
          <div />
        )}

        {nextBlock && (
          <button
            type="button"
            onClick={() => onSelectBlock?.(nextBlock)}
            className="h-9 px-3.5 rounded-md bg-[#141414] border border-[#00D4AA]/35 hover:bg-[#00D4AA]/15 text-[12.5px] font-medium text-[#F5F5F5] flex items-center gap-2 transition-colors"
          >
            <span className="truncate max-w-[220px]">
              Next: {isTeacherMode ? nextBlock.title : cleanStudentHeading(nextBlock.title)}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#00D4AA]" />
          </button>
        )}
      </footer>
    </div>
  );
}
