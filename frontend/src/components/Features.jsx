import React from 'react';
import {
  Activity,
  Sparkles,
  FileSpreadsheet,
  FlaskConical,
  CheckSquare,
  AlertTriangle,
} from 'lucide-react';

const CHAPTER_1_BLOCKS = [
  {
    num: '01',
    title: 'Distance-Time Graphs & Speed',
    formula: 'v = s / t',
    tag: 'Block 1',
    summary:
      'Classroom Loop distance vs. displacement simulation, reading speed from d-t gradients, and formula triangle practice.',
  },
  {
    num: '02',
    title: 'Acceleration & Velocity Change',
    formula: 'a = (v − u) / t',
    tag: 'Block 2',
    summary:
      '1D direction-flip simulation distinguishing speed from velocity, plus positive and negative acceleration worked examples.',
  },
  {
    num: '03',
    title: 'v-t Gradient & Shaded Area',
    formula: 'a = Δv / Δt · s = area',
    tag: 'Block 3',
    summary:
      'Synchronized v-t and d-t graphs with draggable gradient calipers and exact rectangle + triangle area breakdown.',
  },
  {
    num: '04',
    title: 'Uniform Acceleration Equation',
    formula: 'v² = u² + 2as',
    tag: 'Block 4',
    summary:
      'Time-independent motion problems with structured u, v, a, s checklists, Examiner Alerts, and calm Self-Checks.',
  },
];

const STUDIO_PILLARS = [
  {
    icon: Sparkles,
    accent: '#00D4AA',
    badge: 'Edexcel-Grounded',
    title: 'AI Physics Tutor Built for Real Understanding',
    description:
      'Docked directly alongside every lesson, graph, and worksheet. Tap any caliper reading, worked example, or question to reason step by step with an AI Physics Tutor grounded in Edexcel mark schemes and examiner reports.',
    highlights: [
      'Sees your live graph probe, gradient reading, and active formula',
      'Coaches you with hints and questions instead of dumping answers',
      'Surfaces real Examiner Alerts so you avoid common exam mistakes',
    ],
  },
  {
    icon: Activity,
    accent: '#FF6B35',
    badge: 'Interactive Simulations',
    title: 'Touchable Motion Graphs & Visual Demos',
    description:
      'Every Chapter 1 concept opens with hands-on physics: walk a 24 m classroom loop, flip velocity direction vectors, scrub synchronized d-t and v-t traces, and match motion stories directly on the graph.',
    highlights: [
      'Draggable gradient calipers showing rise over run (Δy / Δt)',
      'Live shaded area under v-t graphs split into rectangles and triangles',
      'Full keyboard controls and reduced-motion friendly playback',
    ],
  },
  {
    icon: FileSpreadsheet,
    accent: '#6C5CE7',
    badge: 'Complete Chapter Workspace',
    title: 'Practical Guide, Worksheets & Calm Self-Checks',
    description:
      'Move cleanly across Chapter 1 from Learning Blocks to the ramp, toy car & light gates Practical Guide, side-by-side original past-paper Worksheets, and untimed Self-Checks with quiet progress tracking.',
    highlights: [
      'Step-by-step ramp, toy car & light gates / motion timer investigation method',
      'Original PDF worksheets paired with instant concept & formula search',
      'Low-stakes Self-Checks with calm review prompts and zero countdown pressure',
    ],
  },
];

export default function Features() {
  return (
    <section
      id="chapter-1"
      className="w-full py-20 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[#050505] border-b border-[#1F1F1F]"
    >
      <div className="max-w-7xl mx-auto space-y-16">
        {/* Section Heading */}
        <div className="space-y-4 max-w-3xl">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#00D4AA]">
              01 // Live Chapter 1 Experience
            </span>
            <span className="h-[2px] w-12 bg-[#00D4AA]" aria-hidden="true" />
          </div>
          <h2
            className="font-display font-semibold text-[#F5F5F5] tracking-[-0.02em] leading-[1.15] text-balance"
            style={{ fontSize: 'clamp(1.75rem, 1.2rem + 2vw, 2.75rem)' }}
          >
            Unit 1 · Chapter 1: Movement and Position, live inside the studio.
          </h2>
          <p className="text-[#9CA3AF] text-base leading-relaxed max-w-[62ch] text-pretty">
            Everything shown here is ready to study in EDUVLE today: four structured Learning Blocks, touchable motion graphs, Guided Practice, a motion Practical Guide, past-paper Worksheets, and your docked AI Physics Tutor.
          </p>
        </div>

        {/* 4 Live Learning Blocks */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-medium text-[#F5F5F5]">
              Chapter 1 Learning Sequence
            </h3>
            <span className="font-mono text-xs text-[#9CA3AF]">
              4 Learning Blocks · Practical · Worksheet · Quiz
            </span>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 list-none p-0 m-0">
            {CHAPTER_1_BLOCKS.map((block) => (
              <li
                key={block.num}
                className="landing-card landing-reveal p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-[#00D4AA] bg-[#00D4AA]/10 border border-[#00D4AA]/25 px-2 py-0.5 rounded">
                      {block.tag}
                    </span>
                    <span className="font-mono text-[11px] text-[#9CA3AF]">
                      {block.num} / 04
                    </span>
                  </div>

                  <h4 className="font-display text-base font-semibold text-[#F5F5F5] leading-snug">
                    {block.title}
                  </h4>

                  <div className="bg-[#050505] border border-[#1F1F1F] rounded px-3 py-2 font-mono text-xs text-[#00D4AA]">
                    {block.formula}
                  </div>

                  <p className="text-sm text-[#9CA3AF] leading-relaxed text-pretty">
                    {block.summary}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* 3 Core Studio Pillars */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {STUDIO_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                className="landing-card landing-reveal p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className="w-10 h-10 rounded-md bg-[#050505] border border-[#1F1F1F] flex items-center justify-center shrink-0"
                      style={{ color: pillar.accent }}
                    >
                      <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                    <span
                      className="font-mono text-[11px] uppercase tracking-[0.07em] px-2.5 py-1 rounded bg-[#050505] border border-[#1F1F1F]"
                      style={{ color: pillar.accent }}
                    >
                      {pillar.badge}
                    </span>
                  </div>

                  <h3 className="font-display text-xl font-semibold text-[#F5F5F5] leading-snug">
                    {pillar.title}
                  </h3>

                  <p className="text-sm text-[#9CA3AF] leading-relaxed text-pretty">
                    {pillar.description}
                  </p>
                </div>

                <ul className="pt-4 border-t border-[#1F1F1F] space-y-2 text-xs text-[#D1D5DB] list-none p-0 m-0">
                  {pillar.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span
                        className="font-mono mt-0.5 shrink-0"
                        style={{ color: pillar.accent }}
                        aria-hidden="true"
                      >
                        •
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        {/* Compact Studio Surfaces Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-4 flex items-start gap-3">
            <FlaskConical className="w-4 h-4 text-[#00D4AA] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-display text-sm font-semibold text-[#F5F5F5]">
                Motion Investigation Practical
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Ramp, toy car, metre ruler, and stopwatch / light gates investigation method and accuracy tips.
              </p>
            </div>
          </div>

          <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-[#FF6B35] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-display text-sm font-semibold text-[#F5F5F5]">
                Edexcel Examiner Alerts
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Real examiner report warnings placed directly beside worked examples and past-paper tasks.
              </p>
            </div>
          </div>

          <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-4 flex items-start gap-3">
            <CheckSquare className="w-4 h-4 text-[#6C5CE7] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-display text-sm font-semibold text-[#F5F5F5]">
                Quick Jump &amp; Tutor Dock
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Press <kbd className="font-mono text-[#F5F5F5] bg-[#050505] border border-[#1F1F1F] px-1 py-0.5 rounded text-[10px]">Ctrl K</kbd> to jump topics and <kbd className="font-mono text-[#F5F5F5] bg-[#050505] border border-[#1F1F1F] px-1 py-0.5 rounded text-[10px]">Ctrl .</kbd> to toggle the resizable AI Tutor dock.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
