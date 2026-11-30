import React from 'react';
import { Compass, Activity, BookOpen, CheckCircle2 } from 'lucide-react';

const PROTOCOL_STAGES = [
  {
    num: '01',
    stage: 'Stage 1',
    title: 'Foundation & Intuition',
    accent: '#00D4AA',
    icon: Compass,
    description:
      'Start every block with visual simulations before equations — from walking the 24 m Classroom Loop to flipping 1D velocity vectors — paired with crystal-clear stacked equations.',
    artifact: 'Classroom Loop · 1D Vector Flip · Formula Triangle',
  },
  {
    num: '02',
    stage: 'Stage 2',
    title: 'Interactive Motion Graph',
    accent: '#FF6B35',
    icon: Activity,
    description:
      'Explore synchronized distance-time and velocity-time plots directly on an oscilloscope grid. Drag gradient calipers, shade area intervals, and match real motion stories.',
    artifact: 'd-t / v-t Sync · Δy/Δt Calipers · Exact Area Split',
  },
  {
    num: '03',
    stage: 'Stage 3',
    title: 'Guided Practice + AI Tutor',
    accent: '#6C5CE7',
    icon: BookOpen,
    description:
      'Step through I Do / We Do worked examples with explicit units, Examiner Alerts, and substitutions. Any tap connects your current graph or equation to the AI Physics Tutor.',
    artifact: 'Worked Examples · Examiner Alerts · AI Tutor Coaching',
  },
  {
    num: '04',
    stage: 'Stage 4',
    title: 'Calm Self-Check & Application',
    accent: '#22C55E',
    icon: CheckCircle2,
    description:
      'Confirm mastery with untimed Self-Checks and a quick reflection, then apply your skills to the motion Practical Guide, side-by-side original Worksheet PDF, and chapter quiz.',
    artifact: 'Untimed Self-Checks · Practical Guide · Original Worksheet',
  },
];

export default function Protocol() {
  return (
    <section
      id="protocol"
      className="w-full py-20 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[#050505] border-b border-[#1F1F1F]"
    >
      <div className="max-w-7xl mx-auto space-y-12">
        <div className="space-y-4 max-w-3xl">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#00D4AA]">
              03 // Learning Protocol
            </span>
            <span className="h-[2px] w-12 bg-[#00D4AA]" aria-hidden="true" />
          </div>
          <h2
            className="font-display font-semibold text-[#F5F5F5] tracking-[-0.02em] leading-[1.15] text-balance"
            style={{ fontSize: 'clamp(1.75rem, 1.2rem + 2vw, 2.75rem)' }}
          >
            Four deliberate stages in every Learning Block.
          </h2>
          <p className="text-[#9CA3AF] text-base leading-relaxed max-w-[62ch] text-pretty">
            Each Chapter 1 block follows the same calm, repeatable sequence so students build physical intuition first, verify mathematically on live graphs, and apply cleanly under exam conditions.
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-2 gap-6 list-none p-0 m-0">
          {PROTOCOL_STAGES.map((item) => {
            const Icon = item.icon;
            return (
              <li
                key={item.num}
                className="landing-card landing-reveal p-6 sm:p-7 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className="font-display font-bold text-2xl tabular-nums leading-none"
                        style={{ color: item.accent }}
                      >
                        {item.num}
                      </span>
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#9CA3AF]">
                        // {item.stage}
                      </span>
                    </div>

                    <div
                      className="w-9 h-9 rounded-md bg-[#050505] border border-[#1F1F1F] flex items-center justify-center shrink-0"
                      style={{ color: item.accent }}
                    >
                      <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                  </div>

                  <h3 className="font-display text-xl font-semibold text-[#F5F5F5]">
                    {item.title}
                  </h3>

                  <p className="text-sm text-[#9CA3AF] leading-relaxed text-pretty">
                    {item.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#1F1F1F] flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#9CA3AF]">
                    {item.artifact}
                  </span>
                  <span
                    className="h-[2px] w-8 shrink-0"
                    style={{ backgroundColor: item.accent }}
                    aria-hidden="true"
                  />
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
