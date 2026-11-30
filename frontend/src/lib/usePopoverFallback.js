import { useEffect, useState, useCallback } from 'react';

/**
 * Feature-detect native HTML Popover API per Modern Web Guidance
 * (check `popover` on `HTMLElement.prototype`).
 */
export function supportsNativePopover() {
  return (
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover')
  );
}

/**
 * Lightweight, zero-dependency baseline-aware fallback for `[popover="auto"]`
 * elements. When the browser natively supports the Popover API, this hook is a
 * pure no-op and lets native top-layer promotion, `popovertarget`, light-dismiss,
 * and `Esc` handling run without JS overhead.
 *
 * In older browsers lacking native Popover support, it toggles the `:popover-open`
 * compatibility class (`.\:popover-open`) and handles click-outside + `Esc`.
 */
export function usePopoverFallback(triggerRef, popoverRef) {
  const [fallbackOpen, setFallbackOpen] = useState(false);

  const toggleFallback = useCallback(() => {
    if (supportsNativePopover()) return;
    setFallbackOpen((prev) => !prev);
  }, []);

  const closeFallback = useCallback(() => {
    if (supportsNativePopover()) {
      const el = popoverRef?.current;
      if (el && typeof el.hidePopover === 'function') {
        try {
          el.hidePopover();
        } catch {
          // Ignore if popover is already hidden
        }
      }
      return;
    }
    setFallbackOpen(false);
  }, [popoverRef]);

  useEffect(() => {
    if (supportsNativePopover()) return undefined;
    const popoverEl = popoverRef?.current;
    if (!popoverEl) return undefined;

    popoverEl.classList.toggle(':popover-open', fallbackOpen);
    if (!fallbackOpen) return undefined;

    const handleDocClick = (e) => {
      if (
        popoverEl.contains(e.target) ||
        triggerRef?.current?.contains(e.target)
      ) {
        return;
      }
      setFallbackOpen(false);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setFallbackOpen(false);
        triggerRef?.current?.focus?.();
      }
    };

    document.addEventListener('pointerdown', handleDocClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleDocClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [fallbackOpen, popoverRef, triggerRef]);

  return {
    isNative: supportsNativePopover(),
    fallbackOpen,
    toggleFallback,
    closeFallback,
  };
}
