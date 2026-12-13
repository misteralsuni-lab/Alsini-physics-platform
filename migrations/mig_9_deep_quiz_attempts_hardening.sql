-- =====================================================================================
-- MIGRATION 9: Deep Quiz Subsystem — Hardened Chapter-Scoped `public.quiz_attempts`
-- =====================================================================================
-- SAFETY (NON-DESTRUCTIVE & STRICTLY IDEMPOTENT)
--   Contains NO `DROP TABLE`, NO `TRUNCATE`, NO `DELETE`, NO `DROP COLUMN`, and NO
--   `resource_chunks` embedding mutation. Existing `quiz_attempts` rows are preserved
--   intact and backfilled non-destructively.
--
-- PURPOSE (GitHub Issue #35 — Track 3 Deep Quiz Subsystem, ADR-0007)
--   1. Allow chapter-scoped quiz attempts without requiring a legacy PDF worksheet
--      `resource_id` (`ALTER COLUMN resource_id DROP NOT NULL`).
--   2. Extend `public.quiz_attempts` with `chapter_id`, `question_id`, `spec_refs`,
--      `grading_mode`, and `criteria_breakdown`.
--   3. Constrain `grading_mode` and score bounds (`0 <= score <= max_score`).
--   4. Add composite lookup index `(student_id, chapter_id, created_at DESC)` and
--      GIN `spec_refs` index for sub-20ms mastery queries.
--   5. Ensure Row Level Security (RLS) is enabled with strict owner-scoped policies.
-- =====================================================================================

BEGIN;

-- -------------------------------------------------------------------------------------
-- 1. Relax `resource_id` NOT NULL so chapter-scoped quiz items work independently
-- -------------------------------------------------------------------------------------
ALTER TABLE public.quiz_attempts ALTER COLUMN resource_id DROP NOT NULL;

-- -------------------------------------------------------------------------------------
-- 2. Add Deep Quiz telemetry & rubric provenance columns idempotently
-- -------------------------------------------------------------------------------------
ALTER TABLE public.quiz_attempts
    ADD COLUMN IF NOT EXISTS chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL;

ALTER TABLE public.quiz_attempts
    ADD COLUMN IF NOT EXISTS question_id VARCHAR(64);

ALTER TABLE public.quiz_attempts
    ADD COLUMN IF NOT EXISTS spec_refs TEXT[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE public.quiz_attempts
    ADD COLUMN IF NOT EXISTS grading_mode VARCHAR(32) NOT NULL DEFAULT 'deterministic';

ALTER TABLE public.quiz_attempts
    ADD COLUMN IF NOT EXISTS criteria_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Defensive normalization for pre-existing rows
UPDATE public.quiz_attempts
SET grading_mode = 'legacy'
WHERE grading_mode IS NULL OR btrim(grading_mode) = '';

UPDATE public.quiz_attempts
SET spec_refs = '{}'::text[]
WHERE spec_refs IS NULL;

UPDATE public.quiz_attempts
SET criteria_breakdown = '[]'::jsonb
WHERE criteria_breakdown IS NULL;

-- Backfill `chapter_id` from `public.resources` where available
UPDATE public.quiz_attempts qa
SET chapter_id = r.chapter_id
FROM public.resources r
WHERE qa.resource_id = r.id
  AND qa.chapter_id IS NULL
  AND r.chapter_id IS NOT NULL;

-- -------------------------------------------------------------------------------------
-- 3. Idempotent integrity constraints
-- -------------------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_quiz_attempts_grading_mode'
          AND conrelid = 'public.quiz_attempts'::regclass
    ) THEN
        ALTER TABLE public.quiz_attempts
            ADD CONSTRAINT chk_quiz_attempts_grading_mode
            CHECK (grading_mode IN ('deterministic', 'rag_examiner', 'deterministic_fallback', 'legacy'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_quiz_attempts_score_bounds'
          AND conrelid = 'public.quiz_attempts'::regclass
    ) THEN
        ALTER TABLE public.quiz_attempts
            ADD CONSTRAINT chk_quiz_attempts_score_bounds
            CHECK (
                max_score IS NULL
                OR (
                    max_score > 0
                    AND (score IS NULL OR (score >= 0 AND score <= max_score))
                )
            );
    END IF;
END $$;

-- -------------------------------------------------------------------------------------
-- 4. Targeted indexes for sub-20ms student mastery & spec-ref queries
-- -------------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_student_chapter_created
    ON public.quiz_attempts(student_id, chapter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_spec_refs_gin
    ON public.quiz_attempts USING gin (spec_refs);

-- -------------------------------------------------------------------------------------
-- 5. Enable & harden owner-scoped Row Level Security (RLS)
-- -------------------------------------------------------------------------------------
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'quiz_attempts'
          AND policyname = 'Users can view their own quiz attempts'
    ) THEN
        CREATE POLICY "Users can view their own quiz attempts"
            ON public.quiz_attempts
            FOR SELECT
            TO authenticated
            USING (auth.uid() = student_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'quiz_attempts'
          AND policyname = 'Users can insert their own quiz attempts'
    ) THEN
        CREATE POLICY "Users can insert their own quiz attempts"
            ON public.quiz_attempts
            FOR INSERT
            TO authenticated
            WITH CHECK (
                auth.uid() = student_id
                AND (max_score IS NULL OR (max_score > 0 AND score >= 0 AND score <= max_score))
            );
    END IF;
END $$;

COMMENT ON COLUMN public.quiz_attempts.chapter_id IS
    'Chapter owning this quiz attempt (e.g. Chapter 1 Movement & Position).';
COMMENT ON COLUMN public.quiz_attempts.question_id IS
    'Canonical server-owned question identifier (e.g. ch1-q01 .. ch1-q12).';
COMMENT ON COLUMN public.quiz_attempts.spec_refs IS
    'Edexcel 4PH1/4XPH1 specification references assessed by this attempt.';
COMMENT ON COLUMN public.quiz_attempts.grading_mode IS
    'How the attempt was marked: deterministic, rag_examiner, deterministic_fallback, or legacy.';
COMMENT ON COLUMN public.quiz_attempts.criteria_breakdown IS
    'Per-criterion mark-scheme evaluation array ([{criterion_id, marks, awarded, detail}]).';

COMMIT;
