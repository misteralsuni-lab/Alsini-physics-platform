import React from 'react';
import { ArrowRight, Check, Clock, Send } from 'lucide-react';
import Button from './Button';

const LIVE_FEATURES = [
  '4 Interactive Learning Blocks on Movement and Position',
  'Touchable d-t & v-t Motion Graphs with Gradient & Area Labs',
  'AI Physics Tutor grounded in Edexcel mark schemes & examiner reports',
  'Motion Practical Guide, Original Past-Paper Worksheet & Calm Self-Checks',
];

const UPCOMING_FEATURES = [
  'AS & A2 Mechanics, Waves & Electricity Studios (Planned)',
  'Interactive 3D Ramp, Toy Car & Light Gates Virtual Lab (Next Milestone)',
  'Core Practical Uncertainty Analysis & Synoptic Exam Practice (Planned)',
];

export default function CTA({ isOpenPreview = false }) {
  return (
    <section
      id="start"
      className="w-full py-20 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[#0D0D0D] border-b border-[#1F1F1F]"
    >
      <div className="max-w-7xl mx-auto space-y-12">
        <div className="space-y-4 max-w-3xl">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#00D4AA]">
              04 // Enter The Studio
            </span>
            <span className="h-[2px] w-12 bg-[#00D4AA]" aria-hidden="true" />
          </div>
          <h2
            className="font-display font-semibold text-[#F5F5F5] tracking-[-0.02em] leading-[1.15] text-balance"
            style={{ fontSize: 'clamp(1.75rem, 1.2rem + 2vw, 2.75rem)' }}
          >
            Start Chapter 1 in EDUVLE today.
          </h2>
          <p className="text-[#9CA3AF] text-base leading-relaxed max-w-[60ch] text-pretty">
            Sign in with a free student account to save your quiet XP progress, unlock the docked AI Physics Tutor, and work through live IGCSE Chapter 1 lessons and worksheets.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Live Now — Edexcel IGCSE Physics */}
          <div className="landing-reveal bg-[#050505] border border-[#00D4AA]/40 rounded-lg p-6 sm:p-8 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#00D4AA] bg-[#00D4AA]/10 border border-[#00D4AA]/30 px-2.5 py-1 rounded">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Live Now · Free Student Access</span>
                </span>
                <span className="font-mono text-xs text-[#9CA3AF]">
                  4XPH1 · Unit 1
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F5]">
                  Edexcel IGCSE Physics
                </h3>
                <p className="text-sm text-[#9CA3AF] leading-relaxed">
                  Chapter 1: Movement and Position. Interactive lessons, graphs, practical guide, and worksheets ready for study right now.
                </p>
              </div>

              <ul className="space-y-3 text-sm text-[#F5F5F5] list-none p-0 m-0 pt-2">
                {LIVE_FEATURES.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="w-4 h-4 text-[#00D4AA] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#1F1F1F]">
              <Button to={isOpenPreview ? '/dashboard' : '/auth'} variant="primary" className="w-full sm:w-auto">
                <span>Enter IGCSE Studio</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
              <span className="font-mono text-xs text-[#9CA3AF]">
                Free account · Instant Chapter 1 access
              </span>
            </div>
          </div>

          {/* Card 2: Coming Soon — Edexcel A-Level Physics & Upcoming Labs */}
          <div className="landing-reveal bg-[#050505] border border-[#1F1F1F] rounded-lg p-6 sm:p-8 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#FF6B35] bg-[#FF6B35]/10 border border-[#FF6B35]/30 px-2.5 py-1 rounded">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Coming Soon · In Development</span>
                </span>
                <span className="font-mono text-xs text-[#9CA3AF]">
                  IAS / IAL &amp; IGCSE Roadmap
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F5]">
                  Edexcel A-Level Physics
                </h3>
                <p className="text-sm text-[#9CA3AF] leading-relaxed">
                  A-Level modules are not live yet, currently in development alongside our upcoming 3D Ramp, Toy Car &amp; Light Gates virtual lab. Join Telegram for release alerts and syllabus voting.
                </p>
              </div>

              <ul className="space-y-3 text-sm text-[#D1D5DB] list-none p-0 m-0 pt-2">
                {UPCOMING_FEATURES.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span
                      className="font-mono text-[#FF6B35] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      →
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-[#1F1F1F]">
              <Button
                variant="outline"
                href="https://t.me/+K6arhuYMZss2YzE0"
                target="_blank"
                className="w-full sm:w-auto"
              >
                <Send className="w-4 h-4 text-[#00D4AA]" aria-hidden="true" />
                <span>Get Release Updates on Telegram</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
