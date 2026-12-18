import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  Check,
  LogOut,
  LogIn,
  BookOpen,
} from 'lucide-react';

export default function InnerSideMenu({
  mode = 'tree', // 'tree' | 'unified' | 'syllabus'
  isOpen = true,
  onToggle,
  unitLabel = 'PHYSICS SYLLABUS',
  chapterTitle = 'Units & Chapters',
  groups = [],
  activeItemId,
  onSelectItem,
  completedIds = [],
  sections = [],
  activeSectionId = 'lessons',
  onSelectSection,
  progress = null,
  autoTuckedHint = false,
  isTeacherMode = false,
  isLoading = false,
  isPreviewGuest = false,
  onSignOut,
}) {
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const widthClass = mode === 'unified' ? 'w-[248px]' : 'w-[240px]';
  const completedSet = new Set(completedIds);

  const toggleGroup = (groupId) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const progressPct =
    progress && progress.totalBlocks > 0
      ? Math.min(100, Math.round((progress.completedBlocks / progress.totalBlocks) * 100))
      : 0;

  return (
    <aside
      aria-label="Course syllabus navigation"
      aria-hidden={!isOpen}
      inert={!isOpen || undefined}
      className={[
        'h-full bg-[#0A0A0A] flex flex-col overflow-hidden select-none shrink-0 transition-[width,opacity] duration-200 ease-out',
        isOpen
          ? `${widthClass} opacity-100 border-r border-white/[0.08]`
          : 'w-0 opacity-0 border-r-0 pointer-events-none',
      ].join(' ')}
    >
      {/* Inner wrapper keeps exact width during collapse transition to prevent text reflow */}
      <div className={`${mode === 'unified' ? 'w-[248px]' : 'w-[240px]'} h-full flex flex-col`}>
        {/* Header */}
        <div className="px-3 py-2.5 border-b border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <p className="font-studio-mono text-[10px] tracking-[0.08em] uppercase text-[#6B7280] truncate">
              {unitLabel}
            </p>
            <h2 className="font-studio-display text-[13px] font-medium text-[#F5F5F5] truncate mt-0.5">
              {chapterTitle}
            </h2>
          </div>

          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              title="Collapse syllabus panel"
              aria-label="Collapse syllabus panel"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[#8A8F98] hover:text-[#F5F5F5] hover:bg-[#161616] border border-transparent hover:border-white/[0.08] transition-colors duration-150 shrink-0"
            >
              <PanelLeftClose className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {/* Unified mode (Variant B dev preview) section switcher */}
        {mode === 'unified' && sections.length > 0 && (
          <div className="px-2 py-2 border-b border-white/[0.08] shrink-0">
            <p className="px-2 pb-1.5 font-studio-mono text-[10px] uppercase tracking-[0.08em] text-[#6B7280]">
              Workspace
            </p>
            <div className="grid grid-cols-2 gap-1">
              {sections.map((sec) => {
                const Icon = sec.icon;
                const isActive = activeSectionId === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => onSelectSection?.(sec.id)}
                    className={[
                      'flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[12px] font-medium border transition-all duration-150 ease-out text-left',
                      isActive
                        ? 'bg-[#0D0D0D] text-white border-white/[0.1]'
                        : 'bg-transparent text-[#8A8F98] border-transparent hover:text-[#F5F5F5] hover:bg-[#161616] hover:border-white/[0.08]',
                    ].join(' ')}
                  >
                    {Icon && (
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#00D4AA]' : ''}`}
                        strokeWidth={1.5}
                      />
                    )}
                    <span className="truncate">{sec.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Independently scrollable Units -> Chapters (or tree) list */}
        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin px-2 py-2.5 space-y-2.5">
          {isLoading ? (
            <div className="space-y-2 px-1" aria-label="Loading syllabus">
              <div className="h-6 rounded bg-[#141414] animate-pulse w-3/4" />
              <div className="h-8 rounded bg-[#0D0D0D] animate-pulse w-full" />
              <div className="h-8 rounded bg-[#0D0D0D] animate-pulse w-5/6" />
              <div className="h-6 rounded bg-[#141414] animate-pulse w-2/3 mt-3" />
              <div className="h-8 rounded bg-[#0D0D0D] animate-pulse w-full" />
            </div>
          ) : groups.length === 0 ? (
            <div className="px-2 py-6 text-center text-[12px] text-[#6B7280]">
              No syllabus units available yet.
            </div>
          ) : (
            groups.map((group) => {
              const isCollapsed = !!collapsedGroups[group.id];
              return (
                <div key={group.id}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={!isCollapsed}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left hover:bg-[#141414] transition-colors duration-150 group"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {mode === 'syllabus' && (
                        <BookOpen className="w-3.5 h-3.5 text-[#6B7280] group-hover:text-[#00D4AA] shrink-0 transition-colors" strokeWidth={1.5} />
                      )}
                      <span
                        className={
                          mode === 'syllabus'
                            ? 'text-[11.5px] font-studio-display font-medium text-[#9CA3AF] group-hover:text-[#F5F5F5] truncate'
                            : 'text-[10.5px] font-studio-mono uppercase tracking-[0.07em] text-[#6B7280] group-hover:text-[#9CA3AF] truncate'
                        }
                      >
                        {group.label}
                      </span>
                    </span>
                    {isCollapsed ? (
                      <ChevronRight className="w-3.5 h-3.5 text-[#6B7280] shrink-0" strokeWidth={1.5} />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] shrink-0" strokeWidth={1.5} />
                    )}
                  </button>

                  {!isCollapsed && (
                    <ul className="mt-1 space-y-0.5 pl-1">
                      {group.items.map((item) => {
                        const isActive = activeItemId === item.id;
                        const isCompleted = completedSet.has(item.id);
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => onSelectItem?.(item)}
                              aria-current={isActive ? 'page' : undefined}
                              className={[
                                'relative w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[12.5px] border transition-all duration-150 ease-out text-left group focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60',
                                isActive
                                  ? 'bg-[#141414] text-[#F5F5F5] border-white/[0.1]'
                                  : 'bg-transparent text-[#8A8F98] border-transparent hover:text-[#F5F5F5] hover:bg-[#141414] hover:border-white/[0.06]',
                              ].join(' ')}
                            >
                              {isActive && (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r bg-[#00D4AA]"
                                />
                              )}
                              <span className="flex items-center gap-2 min-w-0">
                                {mode !== 'syllabus' && (
                                  <span
                                    className={[
                                      'w-3.5 h-3.5 rounded-sm flex items-center justify-center shrink-0 border transition-colors duration-150',
                                      isCompleted
                                        ? 'bg-[#00D4AA]/15 border-[#00D4AA]/40 text-[#00D4AA]'
                                        : isActive
                                          ? 'border-[#00D4AA]/60 bg-[#00D4AA]/10'
                                          : 'border-white/[0.1] bg-transparent group-hover:border-white/[0.2]',
                                    ].join(' ')}
                                  >
                                    {isCompleted ? (
                                      <Check className="w-2.5 h-2.5" strokeWidth={2} />
                                    ) : isActive ? (
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#00D4AA]" />
                                    ) : null}
                                  </span>
                                )}
                                <span className="truncate font-medium">{item.label}</span>
                              </span>

                              {/* Technical badges appear ONLY in Teacher/Dev Mode (never in Student syllabus mode) */}
                              {isTeacherMode && item.specBadge && (
                                <span
                                  className={[
                                    'font-studio-mono tabular-nums text-[10px] shrink-0 px-1 py-0.5 rounded',
                                    isActive
                                      ? 'text-[#00D4AA] bg-[#00D4AA]/[0.08]'
                                      : 'text-[#6B7280] group-hover:text-[#9CA3AF]',
                                  ].join(' ')}
                                >
                                  {item.specBadge}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Calm ADR-0003 progress footer + Sign Out */}
        {(progress || onSignOut) && (
          <div className="px-3 py-2.5 border-t border-white/[0.08] shrink-0 bg-[#080808] space-y-2.5">
            {progress && (
              <div>
                <div className="flex items-center justify-between text-[11px] font-studio-mono tabular-nums text-[#8A8F98] mb-1.5">
                  <span>
                    {progress.completedBlocks}/{progress.totalBlocks} blocks
                  </span>
                  <span className="text-[#00D4AA]">{progress.totalXp} XP</span>
                </div>
                <div className="h-[2px] w-full bg-[#1A1A1A] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#00D4AA] transition-all duration-300 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                {autoTuckedHint && (
                  <p className="mt-1.5 text-[10px] font-studio-mono text-[#6B7280] truncate">
                    Auto-tucks when Tutor &gt; 440px
                  </p>
                )}
              </div>
            )}

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className={
                  isPreviewGuest
                    ? 'w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-[12px] font-medium text-[#00D4AA] hover:bg-[#00D4AA]/10 border border-[#00D4AA]/25 transition-colors duration-150'
                    : 'w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-[12px] font-medium text-[#8A8F98] hover:text-[#EF4444] hover:bg-[#EF4444]/10 border border-transparent hover:border-[#EF4444]/20 transition-colors duration-150'
                }
              >
                {isPreviewGuest ? (
                  <>
                    <LogIn className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Sign In</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Sign Out</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
