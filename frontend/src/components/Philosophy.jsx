import React from 'react';
import { Check, Minus } from 'lucide-react';

const CONVENTIONAL_ITEMS = [
  'Passive video playlists and static PDF dumps with zero live feedback.',
  'Countdown timers, streaks, and noisy gamification that rush understanding.',
  'Generic AI chatbots blind to your active graph, equation, or worksheet question.',
  'Cluttered revision pages that bury clear explanations under exam jargon.',
];

const EDUVLE_ITEMS = [
  'Touchable d-t and v-t motion graphs with live gradient calipers and area shading.',
  'Calm, untimed Self-Checks with gentle review prompts and quiet XP progress.',
  'Docked AI Physics Tutor grounded in Edexcel mark schemes and examiner reports.',
  'Clean, focused student lessons with distraction-free equations and worked models.',
];

export default function Philosophy() {
  return (
    <section
      id="philosophy"
      className="w-full py-20 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[#0D0D0D] border-b border-[#1F1F1F]"
    >
      <div className="max-w-7xl mx-auto space-y-12">
        <div className="space-y-4 max-w-3xl">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#FF6B35]">
              02 // Design Philosophy
            </span>
            <span className="h-[2px] w-12 bg-[#FF6B35]" aria-hidden="true" />
          </div>
          <h2
            className="font-display font-semibold text-[#F5F5F5] tracking-[-0.02em] leading-[1.15] text-balance"
            style={{ fontSize: 'clamp(1.75rem, 1.2rem + 2vw, 2.75rem)' }}
          >
            Deep physical intuition over fragmented revision noise.
          </h2>
          <p className="text-[#9CA3AF] text-base leading-relaxed max-w-[62ch] text-pretty">
            Most revision sites scatter notes, videos, and mark schemes across disconnected tabs. EDUVLE brings interactive simulations, Guided Practice, original past-paper Worksheets, and an Edexcel-grounded AI Physics Tutor into one calm studio.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Conventional Platforms */}
          <div className="landing-reveal bg-[#050505] border border-[#1F1F1F] rounded-lg p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#1F1F1F]">
              <h3 className="font-display text-lg font-semibold text-[#9CA3AF]">
                Typical Revision Platforms
              </h3>
              <span className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#6B7280]">
                Passive
              </span>
            </div>

            <ul className="space-y-3.5 text-sm text-[#9CA3AF] leading-relaxed list-none p-0 m-0">
              {CONVENTIONAL_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <Minus
                    className="w-4 h-4 text-[#6B7280] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* EDUVLE Approach */}
          <div className="landing-reveal bg-[#050505] border border-[#00D4AA]/35 rounded-lg p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#1F1F1F]">
              <h3 className="font-display text-lg font-semibold text-[#F5F5F5]">
                EDUVLE Physics Studio
              </h3>
              <span className="font-mono text-[11px] uppercase tracking-[0.07em] text-[#00D4AA] bg-[#00D4AA]/10 border border-[#00D4AA]/30 px-2 py-0.5 rounded">
                Calm Mastery
              </span>
            </div>

            <ul className="space-y-3.5 text-sm text-[#F5F5F5] leading-relaxed list-none p-0 m-0">
              {EDUVLE_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <Check
                    className="w-4 h-4 text-[#00D4AA] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
