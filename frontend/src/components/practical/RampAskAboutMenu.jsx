import React, { useId, useRef } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { usePopoverFallback } from '../../lib/usePopoverFallback';

/**
 * Quiet `?` icon trigger + ZPD-calibrated "Ask About This Practical" popover.
 * Uses native HTML Popover API (`popover="auto"`) with progressive fallback
 * so outside clicks and `Esc` dismiss cleanly without blocking the lab.
 */
export default function RampAskAboutMenu({
  tutorTriggers,
  onSelectTrigger,
}) {
  const rawPopoverId = useId();
  const popoverId = `ramp-ask-tutor-${rawPopoverId.replace(/:/g, '')}`;
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const {
    isNative,
    fallbackOpen,
    toggleFallback,
    closeFallback,
  } = usePopoverFallback(triggerRef, popoverRef);

  const handleActivate = (trigger) => {
    closeFallback();
    onSelectTrigger?.(trigger);
  };

  return (
    <div className="inline-flex items-center shrink-0">
      <button
        ref={triggerRef}
        type="button"
        id="ramp-ask-about-btn"
        popoverTarget={popoverId}
        onClick={isNative ? undefined : toggleFallback}
        aria-label="Ask about this practical"
        title="Ask about this practical"
        aria-expanded={isNative ? undefined : fallbackOpen}
        className="min-h-[34px] min-w-[34px] px-2 rounded-md border border-[#1F1F1F] hover:border-[#00D4AA]/50 bg-[#0D0D0D] text-[#C8CDD5] hover:text-[#00D4AA] inline-flex items-center justify-center transition-colors"
      >
        <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className="ramp-tutor-popover scrollbar-thin"
      >
        <div className="sticky top-0 z-10 px-3 py-2 bg-[#0A0A0A] border-b border-[#1F1F1F] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-studio-display text-xs font-semibold text-[#FFFFFF]">
              Ask About This Practical
            </div>
            <div className="font-studio-mono text-[10px] text-[#00D4AA] truncate">
              {tutorTriggers?.zpdBadgeLabel || 'Guided Practical Prompts'}
            </div>
          </div>
          <button
            type="button"
            onClick={closeFallback}
            aria-label="Close Ask About menu"
            className="min-h-[36px] min-w-[36px] rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-[#FFFFFF] hover:bg-[#141414]"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-2.5 space-y-3">
          {(tutorTriggers?.groups || []).map((group) => (
            <section key={group.id} className="space-y-1.5">
              <h2 className="px-1 font-studio-mono text-[10px] uppercase tracking-wider font-semibold text-[#A1A9B7]">
                {group.title}
              </h2>
              <div className="space-y-1">
                {group.triggers.map((trigger) => {
                  const isActionBadge = trigger.badge === 'Off-Line x';
                  return (
                    <button
                      key={trigger.id}
                      type="button"
                      onClick={() => handleActivate(trigger)}
                      className="w-full min-h-[44px] text-left px-2.5 py-2 rounded-md bg-[#050505] hover:bg-[#141414] border border-[#1F1F1F] hover:border-[#00D4AA]/45 transition-colors flex items-start justify-between gap-2"
                    >
                      <span className="min-w-0 space-y-0.5">
                        <span className="block text-xs font-medium text-[#F5F5F5] leading-snug">
                          {trigger.label}
                        </span>
                        <span className="block text-[11px] text-[#9CA3AF] leading-snug">
                          {trigger.hint}
                        </span>
                      </span>
                      <span
                        className={[
                          'shrink-0 px-1.5 py-0.5 rounded font-studio-mono text-[9.5px] font-semibold border',
                          isActionBadge
                            ? 'bg-[#FF6B35]/15 border-[#FF6B35]/50 text-[#FF6B35]'
                            : 'bg-[#00D4AA]/10 border-[#00D4AA]/30 text-[#00D4AA]',
                        ].join(' ')}
                      >
                        {trigger.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
