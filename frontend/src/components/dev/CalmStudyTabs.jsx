import React, { useMemo, useRef } from 'react';
import { Check, FlaskConical, FileSpreadsheet, CheckSquare } from 'lucide-react';
import { cleanStudentHeading } from '../../lib/studentModeText';

const SURFACE_TABS = [
  { id: 'practicals', label: 'Ramp Lab', icon: FlaskConical, specBadge: '1.5' },
  { id: 'worksheets', label: 'Worksheet', icon: FileSpreadsheet, specBadge: 'PDF' },
  { id: 'quiz', label: 'Quiz', icon: CheckSquare, specBadge: 'MCQ' },
];

/**
 * Accessible single-row horizontal study tablist.
 * Follows Modern Web Guidance (`tabs`):
 * - Single-row horizontal scroll container (never wraps)
 * - Roving tabIndex + ArrowLeft/ArrowRight/Home/End focus movement
 * - Selection by activation (avoids eager-mounting heavy WebGL/PDF tabs on arrowing)
 * - Non-color 3px bottom border indicator via ::after (WCAG 1.4.1 & forced-colors safe)
 */
export default function CalmStudyTabs({
  blocks = [],
  activeSection = 'lessons',
  activeBlockId = null,
  completedBlockIds = [],
  onSelectBlock,
  onSelectSection,
  isTeacherMode = false,
}) {
  const tabRefs = useRef([]);
  const completedSet = useMemo(() => new Set(completedBlockIds), [completedBlockIds]);

  const flatTabs = useMemo(() => {
    const blockTabs = blocks.map((block, idx) => ({
      kind: 'block',
      key: `block-${block.id}`,
      block,
      index: idx + 1,
      label: isTeacherMode ? block.title : cleanStudentHeading(block.title),
      specBadge:
        isTeacherMode && Array.isArray(block.spec_refs) && block.spec_refs.length > 0
          ? block.spec_refs.join('-')
          : null,
      isSelected: activeSection === 'lessons' && activeBlockId === block.id,
      isDone: completedSet.has(block.id),
    }));

    const surfaceTabs = SURFACE_TABS.map((surface) => ({
      kind: 'surface',
      key: `surface-${surface.id}`,
      surfaceId: surface.id,
      icon: surface.icon,
      label: surface.label,
      specBadge: isTeacherMode ? surface.specBadge : null,
      isSelected: activeSection === surface.id,
      isDone: false,
    }));

    return [...blockTabs, ...surfaceTabs];
  }, [blocks, activeSection, activeBlockId, completedSet, isTeacherMode]);

  const handleKeyDown = (event, currentIndex) => {
    const count = flatTabs.length;
    if (count === 0) return;

    let nextIndex = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % count;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = count - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const targetEl = tabRefs.current[nextIndex];
    if (targetEl) {
      targetEl.focus();
      targetEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const activateTab = (tab, index) => {
    const el = tabRefs.current[index];
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (tab.kind === 'block') {
      onSelectBlock?.(tab.block);
    } else {
      onSelectSection?.(tab.surfaceId);
    }
  };

  const blockCount = blocks.length;

  return (
    <div className="calm-tabs-bar">
      <div
        role="tablist"
        aria-label="Chapter study sequence"
        className="calm-tablist"
      >
        {flatTabs.map((tab, idx) => {
          const Icon = tab.icon;
          const showDividerBefore = tab.kind === 'surface' && idx === blockCount && blockCount > 0;

          return (
            <React.Fragment key={tab.key}>
              {showDividerBefore && (
                <span className="calm-tablist-divider" aria-hidden="true" />
              )}
              <button
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                id={`calm-tab-${tab.key}`}
                aria-selected={tab.isSelected}
                tabIndex={tab.isSelected ? 0 : -1}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                onClick={() => activateTab(tab, idx)}
                className="calm-tab"
              >
                {tab.kind === 'block' ? (
                  <span
                    className="calm-tab-badge"
                    data-done={tab.isDone ? 'true' : 'false'}
                    data-active={tab.isSelected ? 'true' : 'false'}
                    aria-hidden="true"
                  >
                    {tab.isDone ? (
                      <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                    ) : (
                      tab.index
                    )}
                  </span>
                ) : (
                  Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}

                <span className="calm-tab-label">{tab.label}</span>

                {tab.specBadge && (
                  <span className="calm-tab-spec">{tab.specBadge}</span>
                )}
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
