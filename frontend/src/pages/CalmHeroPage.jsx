import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  FlaskConical,
  Moon,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { EduvleBrandMark } from '../components/Navbar';
import CalmMotionPreview from '../components/calm/CalmMotionPreview';
import { getHeroPrimaryCta, isOpenPreviewMode } from '../lib/authHelpers';
import {
  applyTheme,
  isCalmThemeRoute,
  resolveInitialTheme,
  restoreLegacyDarkTheme,
  subscribeToThemeChanges,
  toggleCalmTheme,
} from '../lib/theme';
import './heroCalm.css';

const SESSION_STEPS = [
  {
    step: '1. Visual Concept (2 min)',
    detail:
      'Explore a clean motion graph or visual demo first so speed, velocity, and direction click before formulas.',
  },
  {
    step: '2. Interactive Lab Check (3 min)',
    detail:
      'Inspect straight-line gradients, shaded areas, or the Ramp Lab investigation one guided step at a time.',
  },
  {
    step: '3. Clear Exam Check (5 min)',
    detail:
      'Finish an untimed mark-scheme check with step-by-step hints from your on-demand AI Physics Tutor.',
  },
];

const CHAPTER_1_BLOCKS = [
  {
    block: 'Block 1',
    duration: '~5 min',
    title: 'Distance-Time Graphs & Speed',
    formula: {
      lhs: 'v =',
      num: 's',
      den: 't',
      ariaLabel: 'speed v equals distance moved s divided by time taken t',
    },
    outcome:
      'Read speed from straight-line gradients and tell distance apart from displacement.',
  },
  {
    block: 'Block 2',
    duration: '~5 min',
    title: 'Practical & Acceleration',
    formula: {
      lhs: 'a =',
      num: 'v - u',
      den: 't',
      ariaLabel: 'acceleration a equals v minus u divided by time taken t',
    },
    pill: 'Ramp Lab',
    outcome:
      'Investigate a toy car on a ramp with light gates and calculate acceleration.',
  },
  {
    block: 'Block 3',
    duration: '~5 min',
    title: 'Velocity-Time Graphs',
    formula: {
      text: 'gradient = a · area = s',
      ariaLabel: 'gradient equals acceleration a and area equals distance s',
    },
    outcome:
      'Find acceleration from slope and distance from shaded areas under the graph.',
  },
  {
    block: 'Block 4',
    duration: '~5 min',
    title: 'Uniform Acceleration',
    formula: {
      text: 'v² = u² + 2as',
      ariaLabel: 'v squared equals u squared plus 2 a s',
    },
    outcome:
      'Solve constant-acceleration questions using clear u, v, a, s checklists.',
  },
];

const UPCOMING_UNITS = [
  'Forces & Shape',
  'Electricity',
  'Waves & Light',
  'Energy Resources',
  'Magnetism',
];

const ADULTS_ITEMS = [
  {
    icon: BookOpen,
    title: 'Pearson Edexcel IGCSE Physics (4PH1 & 4XPH1) alignment',
    body:
      'Every graph, worked step, and mark-scheme prompt stays strictly within the taught syllabus with zero out-of-scope distractions.',
  },
  {
    icon: ShieldCheck,
    title: 'Cognitive-load design & Socratic AI guardrails',
    body:
      'Untimed checks, crisp scannable steps, Ctrl+K quick jump, and an on-demand AI Physics Tutor that coaches with hints instead of dumping answers.',
  },
  {
    icon: Sparkles,
    title: 'Free student access + Edexcel A-Level Physics Coming Soon',
    body:
      'Try lessons and virtual labs free, no account needed. Sign in free for AI hints, past-paper quizzes, and saved progress. Edexcel A-Level Physics coming soon.',
    telegramHref: 'https://t.me/+K6arhuYMZss2YzE0',
  },
];

export default function CalmHeroPage({
  session = null,
  isOpenPreview = false,
  previewTarget = '/auth',
}) {
  const openPreviewActive = isOpenPreview || isOpenPreviewMode();
  const primaryCta = getHeroPrimaryCta(session, openPreviewActive, previewTarget);
  const authTarget = session ? '/dashboard' : '/auth';
  const authLabel = session ? 'Open Studio' : 'Sign In';

  const [theme, setTheme] = useState(() => resolveInitialTheme());
  const isLight = theme === 'light';

  const handleToggleTheme = () => {
    setTheme((prev) => toggleCalmTheme(prev));
  };

  // Sync DOM attribute + <meta> tags while mounted; restore dark defaults only when leaving calm routes.
  useEffect(() => {
    applyTheme(theme, { persist: false, syncMeta: true });
  }, [theme]);

  useEffect(() => {
    const unsubscribe = subscribeToThemeChanges((nextTheme) => {
      setTheme(nextTheme);
    });
    return () => {
      unsubscribe();
      if (typeof window === 'undefined' || !isCalmThemeRoute(window.location.pathname)) {
        restoreLegacyDarkTheme();
      }
    };
  }, []);

  return (
    <div
      className="calm-themed hero-calm-page"
      data-calm-theme={theme}
    >
      {/* Band 0: 56px Top Bar */}
      <header className="hero-calm-header">
        <a href="#calm-hero-heading" className="skip-link visually-hidden">
          Skip to main content
        </a>

        <div className="hero-calm-header-inner">
          <Link to="/" className="hero-calm-brand">
            <EduvleBrandMark className="w-6 h-6" />
            <span className="font-display font-bold text-lg tracking-[0.08em] uppercase">
              EDUVLE
            </span>
          </Link>

          <nav aria-label="Primary" className="hero-calm-nav-links">
            <a href="#topics" className="hero-calm-nav-link">
              Topics
            </a>
            <a href="#adults" className="hero-calm-nav-link">
              Teachers &amp; Parents
            </a>
          </nav>

          <div className="hero-calm-header-actions">
            <button
              type="button"
              aria-pressed={isLight}
              aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
              onClick={handleToggleTheme}
              className="hero-calm-theme-btn"
            >
              {isLight ? (
                <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{isLight ? 'Dark' : 'Light'}</span>
            </button>

            <Link
              to={authTarget}
              className="hero-calm-btn hero-calm-btn--secondary"
            >
              <span>{authLabel}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="hero-calm-main">
        {/* Band 1: Above-the-Fold H1 Hero (<= 55 words in hero copy) */}
        <section className="hero-calm-band hero-calm-band--hero">
          <div className="hero-calm-grid">
            <div className="hero-calm-copy" data-calm-above-fold-copy="true">
              <p className="hero-calm-eyebrow">
                <span className="hero-calm-eyebrow-dot" aria-hidden="true" />
                <span>Edexcel IGCSE Physics · 4PH1 &amp; 4XPH1</span>
              </p>

              <h1 id="calm-hero-heading" tabIndex={-1} className="hero-calm-h1">
                Understand IGCSE Physics,{' '}
                <span className="hero-calm-cta-text">one step</span> at a time.
              </h1>

              <p className="hero-calm-lead">
                Interactive motion graphs, clear worked steps, and a focused AI Physics Tutor for Pearson Edexcel IGCSE.
              </p>

              <div className="hero-calm-actions">
                <Link
                  to={primaryCta.to}
                  className="hero-calm-btn hero-calm-btn--primary"
                >
                  <span>{primaryCta.label}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>

                <a href="#topics" className="hero-calm-muted-link">
                  <span>Browse topics</span>
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>

              <p className="hero-calm-micro-proof">
                Try lessons and virtual labs free, no account needed. Sign in free for AI hints, past-paper quizzes, and saved progress.
              </p>
            </div>

            <CalmMotionPreview />
          </div>
        </section>

        {/* Band 2: How a 10-Minute Session Works */}
        <section className="hero-calm-band--tinted">
          <div className="hero-calm-band--tinted-inner space-y-7">
            <div className="space-y-2 max-w-[54ch]">
              <p className="font-mono text-xs hero-calm-cta-text m-0">
                10-Minute Session
              </p>
              <h2 className="hero-calm-h2">
                How a 10-Minute Session Works
              </h2>
            </div>

            <ol role="list" className="hero-calm-steps-grid">
              {SESSION_STEPS.map((item) => (
                <li key={item.step} className="hero-calm-step-card">
                  <h3 className="font-display text-base font-semibold m-0 hero-calm-heading-text">
                    {item.step}
                  </h3>
                  <p className="text-sm hero-calm-body-text leading-relaxed text-pretty m-0">
                    {item.detail}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Band 3: Topics (#topics) */}
        <section id="topics" className="hero-calm-band hero-calm-band--section">
          <div className="space-y-8">
            <div className="space-y-2 max-w-[56ch]">
              <p className="font-mono text-xs hero-calm-cta-text m-0">
                Unit 1 · Chapter 1
              </p>
              <h2 className="hero-calm-h2">
                Movement and Position in four focused blocks.
              </h2>
              <p className="text-sm sm:text-base hero-calm-muted-text leading-relaxed text-pretty m-0">
                Start with interactive graphs and the Ramp Lab practical, then check your method at your own pace.
              </p>
              <a
                href="/topics/movement-and-position/"
                className="hero-calm-muted-link"
              >
                <span>Read Chapter 1 Study Guide</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>

            <ol role="list" className="hero-calm-blocks-grid">
              {CHAPTER_1_BLOCKS.map((item) => (
                <li key={item.block} className="hero-calm-block-card">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                      <span className="hero-calm-cta-text">{item.block}</span>
                      <span className="hero-calm-muted-text tabular-nums">{item.duration}</span>
                    </div>

                    <h3 className="font-display text-base font-semibold leading-snug m-0 hero-calm-heading-text">
                      {item.title}
                    </h3>

                    {item.pill && (
                      <span className="hero-calm-ramp-pill">
                        <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{item.pill}</span>
                      </span>
                    )}
                  </div>

                  <div
                    className="hero-calm-formula-pill"
                    aria-label={item.formula.ariaLabel}
                  >
                    {item.formula.num ? (
                      <span className="hero-calm-formula-expr" aria-hidden="true">
                        <span>{item.formula.lhs}</span>
                        <span className="hero-calm-frac">
                          <span className="hero-calm-frac-num">{item.formula.num}</span>
                          <span className="hero-calm-frac-den">{item.formula.den}</span>
                        </span>
                      </span>
                    ) : (
                      <span aria-hidden="true">{item.formula.text}</span>
                    )}
                  </div>

                  <p className="text-sm hero-calm-body-text leading-relaxed text-pretty m-0">
                    {item.outcome}
                  </p>
                </li>
              ))}
            </ol>

            {/* Clearly tagged upcoming units (no dead links) */}
            <div className="hero-calm-upcoming">
              <span className="font-mono text-xs hero-calm-muted-text">
                Upcoming units:
              </span>
              <ul role="list" className="hero-calm-chip-list">
                {UPCOMING_UNITS.map((unit) => (
                  <li key={unit} className="hero-calm-coming-chip">
                    <span>{unit}</span>
                    <span className="hero-calm-coming-tag">Coming soon</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Band 4: For Teachers & Parents (#adults) */}
        <section id="adults" className="hero-calm-band--tinted">
          <div className="hero-calm-band--tinted-inner space-y-7">
            <div className="space-y-2 max-w-[56ch]">
              <p className="font-mono text-xs hero-calm-tertiary-text m-0">
                Built for Clarity
              </p>
              <h2 className="hero-calm-h2">For Teachers &amp; Parents</h2>
            </div>

            <div className="hero-calm-adults-grid">
              {ADULTS_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className="hero-calm-adult-card">
                    <div className="space-y-3">
                      <span className="hero-calm-icon-box" aria-hidden="true">
                        <Icon className="w-4 h-4" />
                      </span>
                      <h3 className="font-display text-base font-semibold leading-snug m-0 hero-calm-heading-text">
                        {item.title}
                      </h3>
                      <p className="text-sm hero-calm-body-text leading-relaxed text-pretty m-0">
                        {item.body}
                      </p>
                    </div>

                    {item.telegramHref && (
                      <div className="pt-2">
                        <a
                          href={item.telegramHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hero-calm-btn hero-calm-btn--secondary"
                        >
                          <Send className="w-4 h-4 hero-calm-cta-text" aria-hidden="true" />
                          <span>Telegram Release Updates</span>
                        </a>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Band 5: Footer */}
      <footer className="hero-calm-footer">
        <div className="hero-calm-footer-inner">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-display font-semibold hero-calm-heading-text">
              EDUVLE
            </span>
            <a
              href="/topics/movement-and-position/"
              className="hero-calm-footer-link"
            >
              Chapter 1 Study Guide
            </a>
            <Link to="/privacy" className="hero-calm-footer-link">
              Privacy Policy
            </Link>
            <a
              href="https://t.me/+K6arhuYMZss2YzE0"
              target="_blank"
              rel="noopener noreferrer"
              className="hero-calm-footer-link"
            >
              Telegram
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              aria-pressed={isLight}
              aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
              onClick={handleToggleTheme}
              className="hero-calm-theme-btn"
            >
              {isLight ? (
                <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{isLight ? 'Dark Mode' : 'Light Mode'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
