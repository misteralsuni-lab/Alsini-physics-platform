import React, { lazy, Suspense } from 'react';
import { Search } from 'lucide-react';
import LearningBlockPlayer from '../lesson/LearningBlockPlayer';
import PracticalGuideView from '../lesson/PracticalGuideView';
import HybridDocumentViewer from '../HybridDocumentViewer';
import SearchPanel from '../SearchPanel';
import QuizEngine from '../QuizEngine';

const RampLabPrototype = lazy(() => import('../practical/RampLabPrototype'));

/**
 * Reuses existing live study components inside `/dev/dashboard-calm`'s
 * Active Study Shell without modifying any live `/dashboard` component.
 */
export default function CalmStudyWorkspace({
  activeSection,
  activeChapterId,
  chapterTitle,
  isChapter1RampLab,
  blocks,
  activeBlock,
  progressByBlockId,
  practicalResource,
  worksheetResource,
  session,
  openPreviewActive,
  isPreviewGuest,
  isTeacherMode,
  isTutorOpen,
  isRampMethodSheetOpen,
  onCloseRampMethodSheet,
  showWorksheetSearch,
  onToggleWorksheetSearch,
  worksheetFocus,
  onWorksheetFocus,
  conceptCardRefs,
  onSelectBlock,
  onSaveBlockProgress,
  onLaunchPractical,
  onReturnToLessons,
  onSyncTutor,
  onOpenTutor,
  onToggleTutor,
}) {
  return (
    <div className="dashboard-calm-reused-surface">
      {activeSection === 'lessons' && (
        <LearningBlockPlayer
          blocks={blocks}
          activeBlock={activeBlock}
          progressByBlockId={progressByBlockId}
          isTeacherMode={isTeacherMode}
          calmVariant={true}
          onSelectBlock={onSelectBlock}
          onSaveProgress={onSaveBlockProgress}
          onLaunchPractical={onLaunchPractical}
          onSyncTutor={onSyncTutor}
        />
      )}

      {activeSection === 'practicals' &&
        (isChapter1RampLab ? (
          <Suspense
            fallback={
              <div className="calm-loading-center">
                Loading Interactive Ramp Lab...
              </div>
            }
          >
            <RampLabPrototype
              session={session}
              isOpenPreview={openPreviewActive}
              isPreviewGuest={isPreviewGuest}
              embeddedInStudio={true}
              practicalResource={practicalResource}
              chapterTitle={chapterTitle}
              isTeacherMode={isTeacherMode}
              isTutorOpen={isTutorOpen}
              methodSheetOpen={isRampMethodSheetOpen}
              onCloseMethodSheet={onCloseRampMethodSheet}
              onSyncTutor={onSyncTutor}
              onReturnToChapter={onReturnToLessons}
              onOpenTutor={onOpenTutor}
              onToggleTutor={onToggleTutor}
            />
          </Suspense>
        ) : (
          <PracticalGuideView
            practicalResource={practicalResource}
            chapterTitle={chapterTitle}
            isTeacherMode={isTeacherMode}
            onSyncTutor={onSyncTutor}
          />
        ))}

      {activeSection === 'worksheets' && (
        <div className="h-full flex flex-col min-h-[70dvh]">
          <div className="calm-worksheet-bar">
            <span className="font-display text-sm font-medium calm-heading-text">
              Worksheet &amp; Visual Notes
            </span>
            <button
              type="button"
              onClick={onToggleWorksheetSearch}
              className="calm-pill-btn"
              aria-pressed={showWorksheetSearch}
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Search</span>
            </button>
          </div>
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <div className="flex-1 min-w-0 overflow-y-auto scrollbar-thin">
              <HybridDocumentViewer
                resourceId={worksheetResource?.id}
                focus={worksheetFocus}
                onFocus={onWorksheetFocus}
                conceptCardRefs={conceptCardRefs}
              />
            </div>
            {showWorksheetSearch && (
              <div className="w-80 shrink-0 border-l border-white/[0.08]">
                <SearchPanel
                  resourceId={worksheetResource?.id}
                  isPreviewGuest={isPreviewGuest}
                  onNavigate={(result) => {
                    const page = result.source_refs?.page ?? result.page_number ?? null;
                    onWorksheetFocus({
                      concept: result.source_refs?.concept || null,
                      focused_chunk: result.id || null,
                      page,
                      type: result.chunk_type || 'concept',
                    });
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {activeSection === 'quiz' && (
        <QuizEngine
          chapterId={activeChapterId}
          resourceId={worksheetResource?.id}
          isPreviewGuest={isPreviewGuest}
          isTeacherMode={isTeacherMode}
          onSyncTutor={onSyncTutor}
          onOpenTutor={onOpenTutor}
        />
      )}
    </div>
  );
}
