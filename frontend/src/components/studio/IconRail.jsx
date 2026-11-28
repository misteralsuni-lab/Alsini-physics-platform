import React from 'react';
import {
  BookOpen,
  FileSpreadsheet,
  FlaskConical,
  CheckSquare,
  Settings,
} from 'lucide-react';

const DEFAULT_ITEMS = [
  { id: 'lessons', label: 'Lessons', icon: BookOpen, shortcut: '1' },
  { id: 'worksheets', label: 'Worksheets', icon: FileSpreadsheet, shortcut: '2' },
  { id: 'practicals', label: 'Practicals', icon: FlaskConical, shortcut: '3' },
  { id: 'quiz', label: 'Quiz', icon: CheckSquare, shortcut: '4' },
];

const DEFAULT_FOOTER_ITEMS = [
  { id: 'settings', label: 'Settings', icon: Settings },
];

function BrandMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="text-[#00D4AA]"
    >
      <rect
        x="2.75"
        y="2.75"
        width="18.5"
        height="18.5"
        rx="4"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <path
        d="M5.5 14.5C7.5 14.5 8.2 8.5 10.2 8.5C12.2 8.5 12.8 15.5 14.8 15.5C16.8 15.5 17.3 10.5 18.5 10.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RailButton({ item, isActive, onSelect }) {
  const Icon = item.icon;
  return (
    <div className="relative group flex items-center justify-center">
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute -left-[6px] top-1.5 bottom-1.5 w-[2px] rounded-r bg-[#00D4AA]"
        />
      )}
      <button
        type="button"
        onClick={() => onSelect?.(item.id)}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={[
          'w-9 h-9 rounded-md flex items-center justify-center border transition-all duration-150 ease-out focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60',
          isActive
            ? 'bg-[#141414] text-white border-white/[0.12]'
            : 'bg-transparent text-[#8A8F98] border-transparent hover:text-[#F5F5F5] hover:bg-[#161616] hover:border-white/[0.08]',
        ].join(' ')}
      >
        <Icon className="w-[17px] h-[17px]" strokeWidth={1.5} />
      </button>

      <div
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-[calc(100%+10px)] z-40 px-2 py-1 rounded-md bg-[#141414] border border-white/[0.12] text-[11px] font-studio-sans font-medium text-[#F5F5F5] whitespace-nowrap flex items-center gap-2"
      >
        <span>{item.label}</span>
        {item.shortcut && (
          <kbd className="font-studio-mono text-[10px] text-[#8A8F98] bg-[#0A0A0A] border border-white/[0.08] px-1 rounded">
            {item.shortcut}
          </kbd>
        )}
      </div>
    </div>
  );
}

export default function IconRail({
  items = DEFAULT_ITEMS,
  footerItems = DEFAULT_FOOTER_ITEMS,
  activeId = 'lessons',
  onSelect,
  brandSlot,
  userInitials = 'MA',
  onBrandClick,
}) {
  return (
    <aside
      aria-label="Primary studio navigation"
      className="w-12 shrink-0 h-full bg-[#050505] border-r border-white/[0.08] flex flex-col items-center justify-between py-2.5 select-none z-20"
    >
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={onBrandClick}
          title="EDUVLE Physics Studio"
          aria-label="EDUVLE Physics Studio"
          className="w-9 h-9 rounded-md flex items-center justify-center hover:bg-[#151515] border border-transparent hover:border-white/[0.08] transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60"
        >
          {brandSlot || <BrandMark />}
        </button>

        <div className="w-6 h-px bg-white/[0.08]" aria-hidden="true" />

        <nav className="flex flex-col items-center gap-1.5">
          {items.map((item) => (
            <RailButton
              key={item.id}
              item={item}
              isActive={activeId === item.id}
              onSelect={onSelect}
            />
          ))}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        <nav className="flex flex-col items-center gap-1.5">
          {footerItems.map((item) => (
            <RailButton
              key={item.id}
              item={item}
              isActive={activeId === item.id}
              onSelect={onSelect}
            />
          ))}
        </nav>

        <div
          title="Student Profile"
          aria-label={`Signed in as ${userInitials}`}
          className="w-7 h-7 rounded-md bg-[#0D0D0D] border border-white/[0.1] flex items-center justify-center font-studio-mono text-[10px] font-medium text-[#8A8F98] tracking-wider"
        >
          {userInitials}
        </div>
      </div>
    </aside>
  );
}
