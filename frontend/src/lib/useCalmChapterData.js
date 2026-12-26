import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabaseClient';
import {
  readPreviewBlockProgress,
  writePreviewBlockProgress,
} from './authHelpers';
import {
  CHAPTER_1_ID,
  buildFallbackChapter1Blocks,
} from './zpdFocusLogic';

function isRichWorksheetResource(resource) {
  if (resource.resource_type && resource.resource_type !== 'worksheet') return false;
  const content = resource.content;
  if (!content || typeof content !== 'object') return false;
  return Boolean(
    content.formulae ||
      content.key_concepts ||
      content.common_mistakes ||
      Object.keys(content).some((key) => /^[0-9]+$/.test(key))
  );
}

/**
 * Loads real Supabase syllabus (units + chapters) and active chapter data
 * (lesson, learning_blocks, resources, progress) for `/dev/dashboard-calm`.
 * Falls back to offline Chapter 1 blocks ONLY when Supabase returns 0 rows.
 */
export function useCalmChapterData({
  activeChapterId = CHAPTER_1_ID,
  currentUser = null,
  isPreviewGuest = true,
}) {
  const [units, setUnits] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [isLoadingSyllabus, setIsLoadingSyllabus] = useState(true);

  const [lesson, setLesson] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [isUsingFallback, setIsUsingFallback] = useState(false);
  const [activeBlockId, setActiveBlockId] = useState(null);
  const [progressByBlockId, setProgressByBlockId] = useState({});
  const [practicalResource, setPracticalResource] = useState(null);
  const [worksheetResource, setWorksheetResource] = useState(null);
  const [isLoadingChapter, setIsLoadingChapter] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const loadSyllabus = async () => {
      setIsLoadingSyllabus(true);
      try {
        const [{ data: uData, error: uErr }, { data: cData, error: cErr }] =
          await Promise.all([
            supabase.from('units').select('*').order('created_at', { ascending: true }),
            supabase
              .from('chapters')
              .select('*, specification_points(id, is_physics_only)')
              .order('created_at', { ascending: true }),
          ]);
        if (cancelled) return;
        if (uErr) throw uErr;
        if (cErr) throw cErr;
        setUnits(uData || []);
        setChapters(cData || []);
      } catch {
        // Non-fatal in offline local dev; fallback Chapter 1 stays usable
      } finally {
        if (!cancelled) setIsLoadingSyllabus(false);
      }
    };
    loadSyllabus();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingChapter(true);

    const loadChapter = async () => {
      try {
        const [lessonsRes, blocksRes, resourcesRes, specRes, progressRes] =
          await Promise.all([
            supabase
              .from('lessons')
              .select('*')
              .eq('chapter_id', activeChapterId)
              .eq('is_published', true)
              .order('created_at', { ascending: true })
              .limit(1)
              .abortSignal(controller.signal),
            supabase
              .from('learning_blocks')
              .select('*')
              .eq('chapter_id', activeChapterId)
              .order('block_index', { ascending: true })
              .abortSignal(controller.signal),
            supabase
              .from('resources')
              .select('*')
              .eq('chapter_id', activeChapterId)
              .abortSignal(controller.signal),
            supabase
              .from('specification_points')
              .select('id')
              .eq('chapter_id', activeChapterId)
              .order('created_at', { ascending: true })
              .limit(1)
              .abortSignal(controller.signal),
            isPreviewGuest
              ? Promise.resolve({ data: [] })
              : supabase
                  .from('student_block_progress')
                  .select('*')
                  .eq('chapter_id', activeChapterId)
                  .abortSignal(controller.signal),
          ]);

        if (controller.signal.aborted) return;

        const loadedLesson = lessonsRes.data?.[0] || null;
        const dbBlocks = blocksRes.data || [];
        const useFallback = dbBlocks.length === 0 && activeChapterId === CHAPTER_1_ID;
        const resolvedBlocks = useFallback ? buildFallbackChapter1Blocks() : dbBlocks;

        setLesson(loadedLesson);
        setBlocks(resolvedBlocks);
        setIsUsingFallback(useFallback);
        setActiveBlockId((prev) =>
          prev && resolvedBlocks.some((b) => b.id === prev)
            ? prev
            : resolvedBlocks[0]?.id || null
        );

        const progressMap = isPreviewGuest ? readPreviewBlockProgress(activeChapterId) : {};
        for (const row of progressRes.data || []) {
          progressMap[row.block_id] = row;
        }
        setProgressByBlockId(progressMap);

        const chapterResources = resourcesRes.data || [];
        setPracticalResource(
          chapterResources.find((r) => r.resource_type === 'practical') || null
        );

        let resolvedWorksheet =
          chapterResources.find(isRichWorksheetResource) ||
          chapterResources.find((r) => !r.resource_type || r.resource_type === 'worksheet') ||
          null;

        if (!resolvedWorksheet && specRes.data?.[0]?.id) {
          const { data: legacyRes } = await supabase
            .from('resources')
            .select('*')
            .eq('specification_point_id', specRes.data[0].id)
            .abortSignal(controller.signal);
          if (!controller.signal.aborted && legacyRes?.length > 0) {
            resolvedWorksheet =
              legacyRes.find(isRichWorksheetResource) || legacyRes[0];
          }
        }
        if (!controller.signal.aborted) {
          setWorksheetResource(resolvedWorksheet);
        }
      } catch {
        if (!controller.signal.aborted && activeChapterId === CHAPTER_1_ID) {
          const fallback = buildFallbackChapter1Blocks();
          setBlocks(fallback);
          setIsUsingFallback(true);
          setActiveBlockId(fallback[0].id);
          setProgressByBlockId(
            isPreviewGuest ? readPreviewBlockProgress(activeChapterId) : {}
          );
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingChapter(false);
      }
    };

    loadChapter();
    return () => controller.abort();
  }, [activeChapterId, isPreviewGuest]);

  const handleSaveBlockProgress = useCallback(
    async (block, patch) => {
      const userId = currentUser?.id || (isPreviewGuest ? 'preview-guest' : null);
      if (!userId || !block?.id) return;
      const existing = progressByBlockId[block.id] || {};
      const nextRow = {
        student_id: userId,
        chapter_id: activeChapterId,
        lesson_id: lesson?.id || 'calm-lesson',
        block_id: block.id,
        status: patch.status || existing.status || 'in_progress',
        is_completed: Boolean(patch.is_completed ?? existing.is_completed),
        completed_at:
          patch.is_completed && !existing.completed_at
            ? new Date().toISOString()
            : existing.completed_at || null,
        xp_awarded:
          typeof patch.xp_awarded === 'number' ? patch.xp_awarded : existing.xp_awarded || 0,
        self_check_score:
          patch.self_check_score !== undefined
            ? patch.self_check_score
            : existing.self_check_score ?? null,
        self_check_attempts:
          patch.self_check_attempts !== undefined
            ? patch.self_check_attempts
            : existing.self_check_attempts || 0,
        self_check_results:
          patch.self_check_results !== undefined
            ? patch.self_check_results
            : existing.self_check_results || {},
        remediation_triggered:
          patch.remediation_triggered !== undefined
            ? Boolean(patch.remediation_triggered)
            : Boolean(existing.remediation_triggered),
        reflection_text:
          patch.reflection_text !== undefined
            ? patch.reflection_text
            : existing.reflection_text ?? null,
      };

      setProgressByBlockId((prev) => {
        const nextMap = { ...prev, [block.id]: nextRow };
        if (isPreviewGuest || isUsingFallback) {
          writePreviewBlockProgress(activeChapterId, nextMap);
        }
        return nextMap;
      });

      if (isPreviewGuest || isUsingFallback || !lesson?.id) return;
      try {
        const { data, error } = await supabase
          .from('student_block_progress')
          .upsert(nextRow, { onConflict: 'student_id,block_id' })
          .select()
          .single();
        if (error) throw error;
        if (data) setProgressByBlockId((prev) => ({ ...prev, [block.id]: data }));
      } catch {
        // Non-fatal: optimistic local state remains intact
      }
    },
    [
      currentUser?.id,
      isPreviewGuest,
      isUsingFallback,
      activeChapterId,
      lesson?.id,
      progressByBlockId,
    ]
  );

  return {
    units,
    chapters,
    isLoadingSyllabus,
    lesson,
    blocks,
    isUsingFallback,
    activeBlockId,
    setActiveBlockId,
    progressByBlockId,
    practicalResource,
    worksheetResource,
    isLoadingChapter,
    handleSaveBlockProgress,
  };
}
