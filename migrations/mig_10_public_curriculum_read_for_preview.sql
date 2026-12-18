-- =====================================================================================
-- MIGRATION 10: Reversible Read-Only Public Curriculum RLS for Open Preview Mode
-- =====================================================================================
-- HOW TO REVOKE / ROLL BACK LATER (run in Supabase SQL Editor after setting
-- VITE_OPEN_PREVIEW_MODE=false on Vercel to return these 4 tables to authenticated-only):
--
--   BEGIN;
--   DROP POLICY IF EXISTS "Open preview read access to units" ON public.units;
--   DROP POLICY IF EXISTS "Open preview read access to chapters" ON public.chapters;
--   DROP POLICY IF EXISTS "Open preview read access to published lessons" ON public.lessons;
--   DROP POLICY IF EXISTS "Open preview read access to published learning blocks" ON public.learning_blocks;
--   COMMIT;
--
-- AUDIT OF EXISTING RLS POLICIES (verified against mig_0 + mig_8 + live REST check):
--   Already public-readable (NO change needed here):
--     - public.resources            ("Allow public read access to resources" USING (true))
--     - public.specification_points ("Allow public read access to specification_points" USING (true))
--     - public.resource_assets      ("resource_assets_public_read" USING (true))
--     - public.resource_chunks      ("resource_chunks_public_read" USING (true); backend-only)
--
--   Curriculum catalog tables granted READ-ONLY (`FOR SELECT TO anon`) by THIS migration:
--     1. public.units
--     2. public.chapters
--     3. public.lessons             (scoped to `is_published = true` ONLY)
--     4. public.learning_blocks     (scoped to blocks whose parent lesson `is_published = true`)
--
--   Private / PII / Student tables EXPLICITLY UNTOUCHED (ZERO `anon` policies):
--     - public.student_block_progress (owner-scoped `TO authenticated USING (auth.uid() = student_id)`)
--     - public.quiz_attempts          (owner-scoped `USING (auth.uid() = student_id)`)
--     - auth.users / any user profile tables (never exposed to `anon`)
--
-- SAFETY
--   Non-destructive, strictly idempotent, read-only (`SELECT` only; zero write grants).
-- =====================================================================================

BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'units'
          AND policyname = 'Open preview read access to units'
    ) THEN
        CREATE POLICY "Open preview read access to units"
            ON public.units
            FOR SELECT
            TO anon
            USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'chapters'
          AND policyname = 'Open preview read access to chapters'
    ) THEN
        CREATE POLICY "Open preview read access to chapters"
            ON public.chapters
            FOR SELECT
            TO anon
            USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'lessons'
          AND policyname = 'Open preview read access to published lessons'
    ) THEN
        CREATE POLICY "Open preview read access to published lessons"
            ON public.lessons
            FOR SELECT
            TO anon
            USING (is_published = true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'learning_blocks'
          AND policyname = 'Open preview read access to published learning blocks'
    ) THEN
        CREATE POLICY "Open preview read access to published learning blocks"
            ON public.learning_blocks
            FOR SELECT
            TO anon
            USING (
                EXISTS (
                    SELECT 1
                    FROM public.lessons l
                    WHERE l.id = learning_blocks.lesson_id
                      AND l.is_published = true
                )
            );
    END IF;
END $$;

COMMIT;

-- =====================================================================================
-- POST-MIGRATION SECURITY VERIFICATION (read-only; run manually in SQL Editor)
-- =====================================================================================
-- Confirm anon policies exist ONLY on public curriculum tables and NEVER on student tables:
-- SELECT tablename, policyname, cmd, roles::text
-- FROM pg_policies
-- WHERE schemaname = 'public'
--   AND tablename IN (
--     'units', 'chapters', 'specification_points', 'lessons', 'learning_blocks',
--     'resources', 'resource_assets', 'student_block_progress', 'quiz_attempts'
--   )
-- ORDER BY tablename, policyname;
-- =====================================================================================
