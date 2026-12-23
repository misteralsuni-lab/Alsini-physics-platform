import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import Button from '../../components/Button';
import { EduvleBrandMark } from '../../components/Navbar';
import CalmMotionPreview from '../../components/dev/CalmMotionPreview';
import './heroCalm.css';

const STUDENT_REASSURANCES = [
  {
    anchor: 'Untimed practice:',
    detail: 'work at your own pace with zero countdown timers.',
  },
  {
    anchor: 'Visual first:',
    detail: 'explore motion graphs before memorising equations.',
  },
  {
    anchor: 'Mark-scheme tutor:',
    detail: 'step-by-step hints linked to your active lesson.',
  },
];

const CHAPTER_1_SEQUENCE = [
  {
    block: 'Block 1',
    spec: 'Spec 1.3-1.4',
    title: 'Distance-Time Graphs & Speed',
    formula: 'v = s / t',
    outcome:
      'Read speed from straight-line gradients and tell distance apart from displacement.',
  },
  {
    block: 'Block 2',
    spec: 'Spec 1.5-1.6',
    title: 'Practical & Acceleration',
    formula: 'a = (v - u) / t',
    outcome:
      'Investigate a toy car on a ramp with light gates and calculate acceleration.',
  },
  {
    block: 'Block 3',
    spec: 'Spec 1.7-1.9',
    title: 'Velocity-Time Graphs',
    formula: 'gradient = a · area = s',
    outcome:
      'Find acceleration from slope and distance from shaded areas under the graph.',
  },
  {
    block: 'Block 4',
    spec: 'Spec 1.10',
    title: 'Uniform Acceleration',
    formula: 'v² = u² + 2as',
    outcome:
      'Solve constant-acceleration questions using clear u, v, a, s checklists.',
  },
];

export default function HeroCalmPreview({ session = null, isOpenPreview = false }) {
  const studioTarget = session || isOpenPreview ? '/dashboard' : '/auth';
  const topActionLabel = session || isOpenPreview ? 'Open Studio' : 'Sign in';

  return (
    <div className="hero-calm-page">
      <header className="hero-calm-header">
        <a href="#calm-hero-heading" className="skip-link visually-hidden">
          Skip to main content
        </a>

        <div className="hero-calm-header-inner">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 min-h-[40px] pr-2 rounded-md text-[#F5F5F5] hover:text-[#00D4AA] transition-colors"
          >
            <EduvleBrandMark className="w-6 h-6" />
            <span className="font-display font-bold text-lg tracking-[0.08em] uppercase">
              EDUVLE
            </span>
          </Link>

          <nav aria-label="Primary">
            <Link
              to={studioTarget}
              className="hero-calm-btn-press inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-md bg-[#0D0D0D] border border-[#24262B] text-sm font-display font-medium text-[#F5F5F5] hover:border-[#00D4AA]/50 hover:bg-[#141414]"
            >
              <span>{topActionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="hero-calm-main">
        {/* Student-First H1 Hero Stage */}
        <section className="hero-calm-band hero-calm-band--hero">
          <div className="hero-calm-grid">
            <div className="hero-calm-copy">
              <p className="hero-calm-eyebrow">
                <span className="hero-calm-eyebrow-dot" aria-hidden="true" />
                <span>Edexcel IGCSE Physics (4XPH1) · Chapter 1</span>
              </p>

              <h1 id="calm-hero-heading" tabIndex={-1} className="hero-calm-h1">
                Understand IGCSE Physics,{' '}
                <span className="text-[#00D4AA]">one calm step</span> at a time.
              </h1>

              <p className="hero-calm-lead">
                Learn Chapter 1: Movement and Position with interactive motion graphs, clear worked examples, and an AI Physics Tutor grounded in Edexcel mark schemes.
              </p>

              <div className="hero-calm-actions">
                <Button
                  to={studioTarget}
                  variant="primary"
                  className="hero-calm-btn-press"
                >
                  <span>Start Chapter 1</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>

                <Button
                  href="#calm-chapter-outline"
                  variant="secondary"
                  className="hero-calm-btn-press"
                >
                  <span>See what is inside</span>
                </Button>
              </div>

              <ul role="list" className="hero-calm-reassurance">
                {STUDENT_REASSURANCES.map((item) => (
                  <li key={item.anchor}>
                    <Check
                      className="w-4 h-4 text-[#00D4AA] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>
                      <strong>{item.anchor}</strong> {item.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <CalmMotionPreview />
          </div>
        </section>

        {/* Calm Below-the-Fold Chapter 1 Outline */}
        <section
          id="calm-chapter-outline"
          className="hero-calm-band hero-calm-band--outline"
        >
          <div className="space-y-8">
            <div className="space-y-2.5 max-w-[56ch]">
              <p className="font-mono text-xs text-[#00D4AA] m-0">
                Unit 1 · Chapter 1
              </p>
              <h2 className="hero-calm-h2">
                Four quiet steps across Movement and Position.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A9B7] leading-relaxed text-pretty m-0">
                Each block pairs a visual graph or demo with worked examples, a practical guide, past-paper worksheets, and an untimed self-check.
              </p>
            </div>

            <ol role="list" className="hero-calm-blocks-grid">
              {CHAPTER_1_SEQUENCE.map((item) => (
                <li key={item.block} className="hero-calm-block-card">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-xs">
                      <span className="text-[#00D4AA]">{item.block}</span>
                      <span className="text-[#A1A9B7] tabular-nums">{item.spec}</span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#F5F5F5] leading-snug m-0">
                      {item.title}
                    </h3>
                  </div>

                  <div className="bg-[#050505] border border-[#1F1F1F] rounded px-3 py-2 font-mono text-xs text-[#00D4AA] tabular-nums">
                    {item.formula}
                  </div>

                  <p className="text-sm text-[#C8CDD5] leading-relaxed text-pretty m-0">
                    {item.outcome}
                  </p>
                </li>
              ))}
            </ol>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#1F1F1F]">
              <p className="text-sm text-[#C8CDD5] m-0">
                Free student access to all four Chapter 1 blocks and the Spec 1.5 ramp practical.
              </p>
              <Button
                to={studioTarget}
                variant="primary"
                className="hero-calm-btn-press"
              >
                <span>Open Chapter 1 Studio</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="hero-calm-footer">
        <div className="hero-calm-footer-inner">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span>EDUVLE · Edexcel IGCSE Physics</span>
            <Link
              to="/privacy"
              className="text-[#C8CDD5] hover:text-[#00D4AA] underline-offset-4 hover:underline"
            >
              Privacy Policy
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs">
            <span className="px-2 py-0.5 rounded bg-[#0D0D0D] border border-[#24262B] text-[#00D4AA]">
              DEV PREVIEW · /dev/hero-calm
            </span>
            <Link
              to="/"
              className="text-[#C8CDD5] hover:text-[#00D4AA] underline-offset-4 hover:underline"
            >
              Compare live /
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
