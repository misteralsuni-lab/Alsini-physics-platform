import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FlaskConical,
  FileSpreadsheet,
  CheckSquare,
  Sparkles,
  BookOpen,
} from 'lucide-react';

/**
 * D2 ZPD Focus-First Dashboard Home ("Today's Focus").
 * Replaces multi-panel chrome on entry with:
 * 1. One clear Zone of Proximal Development (ZPD) recommendation + primary CTA
 * 2. Soft-gated Chapter 1 learning path (real Supabase blocks, free non-linear choice)
 * 3. Direct 1-click study tools (Interactive Ramp Lab, Worksheet, Untimed Quiz)
 */
export default function ZpdFocusHome({
  chapterTitle = 'Movement and Position',
  unitTitle = 'Unit 1 · Forces and Motion',
  zpd,
  isLoading = false,
  isTeacherMode = false,
  isUsingFallback = false,
  onStartPrimary,
  onSelectBlock,
  onOpenSection,
  onOpenTutor,
}) {
  if (isLoading) {
    return (
      <div className="calm-focus-container" aria-label="Loading today's focus">
        <div className="calm-focus-hero calm-focus-skeleton">
          <div className="calm-skeleton-line calm-skeleton-line--short" />
          <div className="calm-skeleton-line calm-skeleton-line--title" />
          <div className="calm-skeleton-line" />
        </div>
      </div>
    );
  }

  const handleSecondary = () => {
    const sec = zpd?.secondaryAction?.section;
    if (sec === 'tutor') {
      onOpenTutor?.();
    } else if (sec) {
      onOpenSection?.(sec);
    }
  };

  return (
    <div className="calm-focus-container">
      {/* Band 1: Primary ZPD Recommendation Card */}
      <section className="calm-focus-hero" aria-labelledby="calm-dash-heading">
        <div className="calm-focus-hero-top">
          <p className="calm-focus-eyebrow">
            <span className="calm-eyebrow-dot" aria-hidden="true" />
            <span>{unitTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{chapterTitle}</span>
          </p>

          <span
            className="calm-status-pill"
            data-kind={zpd.focusKind}
          >
            {zpd.statusLabel}
          </span>
        </div>

        <h1 id="calm-dash-heading" tabIndex={-1} className="calm-focus-h1">
          {zpd.headline}
        </h1>

        <p className="calm-focus-rationale">{zpd.rationale}</p>

        {/* Quiet ADR-0003 Progress Strip (untimed, zero streaks/confetti) */}
        <div className="calm-focus-progress-block">
          <div className="calm-focus-progress-row">
            <span className="calm-mono-meta">
              <strong className="calm-heading-text">{zpd.completedCount}</strong> of{' '}
              {zpd.totalBlocks} parts completed
            </span>
            <span className="calm-mono-meta calm-cta-text">
              {zpd.totalXp} XP
            </span>
            <span className="calm-mono-meta inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>~{zpd.estimatedMinutes} min</span>
            </span>
          </div>
          <progress
            className="calm-progress"
            value={zpd.completedCount}
            max={Math.max(1, zpd.totalBlocks)}
            aria-label={`Chapter progress: ${zpd.completedCount} of ${zpd.totalBlocks} parts completed`}
          />
        </div>

        {/* Single Clear Primary CTA + Calm Secondary Action */}
        <div className="calm-focus-actions">
          <button
            type="button"
            onClick={onStartPrimary}
            className="calm-btn calm-btn--primary"
          >
            <span>{zpd.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {zpd.secondaryAction && (
            <button
              type="button"
              onClick={handleSecondary}
              className="calm-btn calm-btn--secondary"
            >
              {zpd.secondaryAction.section === 'tutor' ? (
                <Sparkles className="w-4 h-4 calm-cta-text" aria-hidden="true" />
              ) : (
                <FlaskConical className="w-4 h-4 calm-alert-text" aria-hidden="true" />
              )}
              <span>{zpd.secondaryAction.label}</span>
            </button>
          )}
        </div>
      </section>

      {/* Band 2: Soft-Gated Chapter Learning Path (Container-Query Grid) */}
      <section className="calm-section-block" aria-labelledby="calm-path-heading">
        <div className="calm-section-header">
          <div>
            <p className="calm-eyebrow-mono">Soft-Gated Sequence</p>
            <h2 id="calm-path-heading" className="calm-section-h2">
              {chapterTitle}: Four Calm Parts
            </h2>
          </div>
          <p className="calm-section-sub">
            Follow the recommended step or jump directly to any part.
          </p>
        </div>

        <div className="calm-cards-stage">
          <ol role="list" className="calm-block-grid">
            {zpd.blockCards.map((card) => (
              <li key={card.blockId} className="calm-block-item">
                <button
                  type="button"
                  onClick={() => onSelectBlock?.(card.block)}
                  className="calm-block-card"
                  data-state={card.state}
                >
                  <div className="calm-block-card-top">
                    <span className="calm-mono-meta calm-cta-text">
                      Part {card.blockIndex}
                    </span>
                    <span className="calm-card-state" data-state={card.state}>
                      {card.completed && (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{card.stateLabel}</span>
                    </span>
                  </div>

                  <h3 className="calm-card-title">{card.title}</h3>

                  {card.hasRampLab && (
                    <span className="calm-ramp-pill">
                      <FlaskConical className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Includes Ramp Lab</span>
                    </span>
                  )}

                  {isTeacherMode && card.specBadge && (
                    <span className="calm-spec-chip">{card.specBadge}</span>
                  )}

                  <p className="calm-card-hint">{card.hint}</p>

                  <div className="calm-block-card-foot">
                    <span className="calm-mono-meta">
                      ~{card.estimatedMinutes} min · {card.completed ? `+${card.xpAwarded} XP` : `${card.xpValue} XP`}
                    </span>
                    <span className="calm-card-go">
                      <span>{card.completed ? 'Review' : 'Open'}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Band 3: Direct Chapter Study Surfaces */}
      <section className="calm-section-block" aria-labelledby="calm-tools-heading">
        <div className="calm-section-header">
          <div>
            <p className="calm-eyebrow-mono">Chapter Study Tools</p>
            <h2 id="calm-tools-heading" className="calm-section-h2">
              Practice, Investigate, and Check
            </h2>
          </div>
        </div>

        <div className="calm-tools-stage">
          <div className="calm-tools-grid">
            <button
              type="button"
              onClick={() => onOpenSection?.('practicals')}
              className="calm-tool-card"
            >
              <span className="calm-tool-icon calm-tool-icon--alert" aria-hidden="true">
                <FlaskConical className="w-4 h-4" />
              </span>
              <div className="calm-tool-copy">
                <h3 className="calm-card-title">Interactive Ramp Lab</h3>
                <p className="calm-card-hint">
                  Collect ramp timings with light gates, plot on an exam grid, and audit anomalies.
                </p>
              </div>
              <span className="calm-card-go">
                <span>Launch lab</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSection?.('worksheets')}
              className="calm-tool-card"
            >
              <span className="calm-tool-icon calm-tool-icon--cta" aria-hidden="true">
                <FileSpreadsheet className="w-4 h-4" />
              </span>
              <div className="calm-tool-copy">
                <h3 className="calm-card-title">Worksheet &amp; Visual Notes</h3>
                <p className="calm-card-hint">
                  Inspect the Chapter 1 worksheet, extracted figures, and searchable concept notes.
                </p>
              </div>
              <span className="calm-card-go">
                <span>Open notes</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSection?.('quiz')}
              className="calm-tool-card"
            >
              <span className="calm-tool-icon calm-tool-icon--tertiary" aria-hidden="true">
                <CheckSquare className="w-4 h-4" />
              </span>
              <div className="calm-tool-copy">
                <h3 className="calm-card-title">Untimed Retrieval Quiz</h3>
                <p className="calm-card-hint">
                  Test your exam method with mark-scheme feedback and step-by-step tutor hints.
                </p>
              </div>
              <span className="calm-card-go">
                <span>Start check</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Dev Prototype Footer */}
      <footer className="calm-focus-footer">
        <span className="calm-mono-meta inline-flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 calm-cta-text" aria-hidden="true" />
          <span>
            Untimed · Soft-gated · Self-paced
            {isUsingFallback ? ' · Offline Chapter 1 preview data' : ''}
          </span>
        </span>
        <div className="calm-focus-footer-links">
          <Link to="/dashboard" className="calm-inline-link">
            Compare live /dashboard
          </Link>
          <Link to="/dev/hero-calm" className="calm-inline-link">
            View /dev/hero-calm
          </Link>
        </div>
      </footer>
    </div>
  );
}
