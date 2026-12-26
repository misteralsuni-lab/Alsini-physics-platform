import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileSpreadsheet,
  FlaskConical,
  Search,
} from 'lucide-react';

/**
 * D2 ZPD Focus-First Launchpad ("Today's Focus") for `/dev/dashboard-calm`.
 * Meets EDUVLE Deep Research Launchpad budgets (<= 3 calm visual zones on load):
 * 1. One dominant Resume / Start Here Hero Card with 1-sentence Advance Organiser,
 *    explicit duration badge, native <progress>, and 1 primary CTA
 * 2. One quiet `Jump to any topic... Ctrl+K` pill
 * 3. Closed-by-default <details> disclosure housing the 4 Chapter 1 blocks +
 *    Virtual Lab, Worksheet, and Untimed Retrieval Quiz
 */
export default function ZpdFocusHome({
  chapterTitle = 'Movement and Position',
  unitTitle = 'Unit 1 · Forces and Motion',
  zpd,
  isLoading = false,
  isTeacherMode = false,
  isUsingFallback = false,
  onStartPrimary,
  onOpenCommandPalette,
  onSelectBlock,
  onOpenSection,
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

  // Keep Advance Organiser to one crisp, scannable sentence
  const firstSentenceMatch = String(zpd?.rationale || '').match(/^[^.!?]+[.!?]/);
  const advanceOrganiser = firstSentenceMatch
    ? firstSentenceMatch[0].trim()
    : zpd?.rationale || '';
  const firstBlock = zpd?.blockCards?.[0]?.block || null;
  const showStartFromPartOne = Boolean(
    firstBlock &&
      (zpd?.targetSection !== 'lessons' || zpd?.primaryBlockId !== firstBlock.id)
  );

  return (
    <div className="calm-focus-container">
      {/* Zone 1: Single Dominant Resume / Start Here Hero Card */}
      <section className="calm-focus-hero" aria-labelledby="calm-dash-heading">
        <div className="calm-focus-hero-top">
          <p className="calm-focus-eyebrow">
            <span className="calm-eyebrow-dot" aria-hidden="true" />
            <span>{unitTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{chapterTitle}</span>
          </p>

          <div className="calm-focus-badges">
            <span className="calm-duration-pill">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>~{zpd.estimatedMinutes} min</span>
            </span>
            <span className="calm-status-pill" data-kind={zpd.focusKind}>
              {zpd.statusLabel}
            </span>
          </div>
        </div>

        <h1 id="calm-dash-heading" tabIndex={-1} className="calm-focus-h1">
          {zpd.headline}
        </h1>

        <p className="calm-focus-rationale">{advanceOrganiser}</p>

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
          </div>
          <progress
            className="calm-progress"
            value={zpd.completedCount}
            max={Math.max(1, zpd.totalBlocks)}
            aria-label={`Chapter progress: ${zpd.completedCount} of ${zpd.totalBlocks} parts completed`}
          />
        </div>

        {/* Primary CTA + quiet Start from Part 1 link when resuming a later block */}
        <div className="calm-focus-actions">
          <button
            type="button"
            id="calm-primary-resume-cta"
            onClick={onStartPrimary}
            className="calm-btn calm-btn--primary"
          >
            <span>{zpd.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {showStartFromPartOne && (
            <button
              type="button"
              id="calm-start-part-1-btn"
              onClick={() => onSelectBlock?.(firstBlock)}
              className="calm-btn calm-btn--quiet"
            >
              <span>Start from Part 1</span>
            </button>
          )}
        </div>
      </section>

      {/* Zone 2: Quiet Quick-Jump Pill (Ctrl+K) */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        aria-label="Jump to any topic with Ctrl+K"
        className="calm-launchpad-jump-pill"
      >
        <span className="calm-launchpad-jump-left">
          <Search className="w-4 h-4 calm-muted-text shrink-0" aria-hidden="true" />
          <span>Jump to any topic...</span>
        </span>
        <kbd className="calm-kbd">Ctrl+K</kbd>
      </button>

      {/* Zone 3: Closed-by-Default Chapter 1 Full Explorer Disclosure */}
      <details className="calm-launchpad-disclosure">
        <summary className="calm-launchpad-summary">
          <span className="calm-launchpad-summary-label">
            Explore all Chapter 1 steps ({zpd.totalBlocks} blocks · Lab · Quiz)
          </span>
          <span className="calm-mono-meta">Free choice</span>
        </summary>

        <div className="calm-launchpad-disclosure-body">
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

                    <h2 className="calm-card-title">{card.title}</h2>

                    {card.hasRampLab && (
                      <span className="calm-ramp-pill">
                        <FlaskConical className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Includes Ramp Lab</span>
                      </span>
                    )}

                    {isTeacherMode && card.specBadge && (
                      <span className="calm-spec-chip">{card.specBadge}</span>
                    )}

                    {card.formula && (
                      <div
                        className="calm-formula-pill"
                        aria-label={card.formula.ariaLabel}
                      >
                        {card.formula.num ? (
                          <span className="calm-formula-expr" aria-hidden="true">
                            <span>{card.formula.lhs}</span>
                            <span className="calm-frac">
                              <span className="calm-frac-num">{card.formula.num}</span>
                              <span className="calm-frac-den">{card.formula.den}</span>
                            </span>
                          </span>
                        ) : (
                          <span aria-hidden="true">{card.formula.text}</span>
                        )}
                      </div>
                    )}

                    <p className="calm-card-hint">{card.hint}</p>

                    <div className="calm-block-card-foot">
                      <span className="calm-mono-meta">
                        ~{card.estimatedMinutes} min ·{' '}
                        {card.completed ? `+${card.xpAwarded} XP` : `${card.xpValue} XP`}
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
                  <h2 className="calm-card-title">Virtual Lab: Ramp Lab</h2>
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
                  <h2 className="calm-card-title">Worksheet &amp; Visual Notes</h2>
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
                  <h2 className="calm-card-title">Untimed Retrieval Quiz</h2>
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
        </div>
      </details>

      {/* Quiet Footer */}
      <footer className="calm-focus-footer">
        <span className="calm-mono-meta inline-flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 calm-cta-text" aria-hidden="true" />
          <span>
            Pearson Edexcel IGCSE Physics · Untimed · Self-paced
            {isUsingFallback ? ' · Local Chapter 1 preview' : ''}
          </span>
        </span>
      </footer>
    </div>
  );
}
