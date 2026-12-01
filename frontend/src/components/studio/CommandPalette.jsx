import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, CornerDownLeft, X } from 'lucide-react';
import { canUseTeacherDevMode, resolveTeacherDevMode } from '../../lib/authHelpers';

function CommandPaletteDialog({
  onClose,
  items = [],
  onSelect,
  placeholder = 'Jump to a chapter, learning block, worksheet, or quiz…',
  user = null,
  isTeacherMode = false,
  footerLabel = 'Physics Studio',
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);
  const canUseTeacher = canUseTeacherDevMode(user, import.meta.env.DEV);
  const effectiveTeacherMode = resolveTeacherDevMode(
    user,
    import.meta.env.DEV,
    isTeacherMode
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const visibleItems = useMemo(
    () => (canUseTeacher ? items : items.filter((item) => !item.teacherOnly)),
    [items, canUseTeacher]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleItems;
    return visibleItems.filter((item) => {
      const haystack = `${item.title} ${item.group} ${item.subtitle || ''} ${
        effectiveTeacherMode ? item.specBadge || '' : ''
      } ${item.keywords || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [visibleItems, query, effectiveTeacherMode]);

  const grouped = useMemo(() => {
    const map = new Map();
    filteredItems.forEach((item, flatIndex) => {
      const groupName = item.group || 'Results';
      if (!map.has(groupName)) map.set(groupName, []);
      map.get(groupName).push({ ...item, flatIndex });
    });
    return Array.from(map.entries());
  }, [filteredItems]);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
      return;
    }
    if (filteredItems.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredItems[selectedIndex];
      if (target) {
        onSelect?.(target);
        onClose?.();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/70 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Jump Command Palette"
        onKeyDown={handleKeyDown}
        className="w-full max-w-[540px] bg-[#0D0D0D] border border-white/[0.12] rounded-lg overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
      >
        <div className="flex items-center gap-2.5 px-3.5 h-11 border-b border-white/[0.08] bg-[#0A0A0A]">
          <Search className="w-4 h-4 text-[#6B7280] shrink-0" strokeWidth={1.5} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={placeholder}
            aria-label="Filter syllabus and tools"
            className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#F5F5F5] placeholder:text-[#6B7280] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="w-6 h-6 rounded flex items-center justify-center text-[#6B7280] hover:text-[#F5F5F5] hover:bg-[#161616] transition-colors duration-150"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>

        <div
          role="listbox"
          aria-label="Quick jump destinations"
          className="max-h-[340px] overflow-y-auto scrollbar-thin p-2 space-y-3 select-none"
        >
          {grouped.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[#6B7280]">
              No matching topics or surfaces for &ldquo;{query}&rdquo;
            </div>
          ) : (
            grouped.map(([groupName, groupItems]) => (
              <div key={groupName}>
                <div className="px-2 pb-1 font-studio-mono text-[10px] uppercase tracking-[0.08em] text-[#6B7280]">
                  {groupName}
                </div>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const isSelected = item.flatIndex === selectedIndex;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setSelectedIndex(item.flatIndex)}
                        onClick={() => {
                          onSelect?.(item);
                          onClose?.();
                        }}
                        className={[
                          'w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-md border text-left transition-colors duration-100',
                          isSelected
                            ? 'bg-[#161616] border-white/[0.1] text-[#F5F5F5]'
                            : 'bg-transparent border-transparent text-[#8A8F98] hover:text-[#F5F5F5]',
                        ].join(' ')}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {Icon && (
                            <Icon
                              className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#00D4AA]' : 'text-[#6B7280]'}`}
                              strokeWidth={1.5}
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium truncate">{item.title}</div>
                            {item.subtitle && (
                              <div className="text-[11.5px] text-[#6B7280] truncate">
                                {item.subtitle}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {effectiveTeacherMode && item.specBadge && (
                            <span className="font-studio-mono tabular-nums text-[10.5px] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/20 px-1.5 py-0.5 rounded">
                              {item.specBadge}
                            </span>
                          )}
                          {isSelected && (
                            <CornerDownLeft className="w-3.5 h-3.5 text-[#6B7280]" strokeWidth={1.5} />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-3 py-2 border-t border-white/[0.08] bg-[#0A0A0A] flex items-center justify-between text-[11px] font-studio-mono text-[#6B7280] select-none">
          <div className="flex items-center gap-3">
            <span>↑↓ navigate</span>
            <span>↵ jump</span>
            <span>esc close</span>
          </div>
          <span>{footerLabel}</span>
        </div>
      </div>
    </div>
  );
}

export default function CommandPalette({ isOpen = false, ...props }) {
  if (!isOpen) return null;
  return <CommandPaletteDialog {...props} />;
}
