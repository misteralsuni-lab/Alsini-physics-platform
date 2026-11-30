import { useEffect } from 'react';

/**
 * Synchronizes native :user-invalid validation state with ARIA attributes
 * (aria-invalid, dynamic aria-describedby error linking, and a single polite
 * live-region announcer) plus a WeakMap-based fallback when :user-invalid is
 * unsupported. Follows Modern Web Guidance for accessible error announcement.
 */
export function useFormValidation(formRef, resetDepsKey = '') {
  useEffect(() => {
    const form = formRef.current;
    if (!form) return undefined;

    const supportsUserInvalid =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('selector(:user-invalid)');

    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.setAttribute('aria-atomic', 'true');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);

    let announceTimer = null;
    let announcedField = null;
    const flagged = new WeakSet();
    const announced = new WeakSet();
    const fallbackDirty = new WeakMap();

    const linkError = (el, shown) => {
      const errorId = el.dataset?.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) {
        el.setAttribute('aria-describedby', ids.join(' '));
      } else {
        el.removeAttribute('aria-describedby');
      }
    };

    const spokenText = (node) => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
        n.replaceWith(`${n.getAttribute('aria-label')}: `);
      });
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };

    const announceError = (el) => {
      const errorId = el.dataset?.error;
      if (!errorId) return;
      const errorNode = document.getElementById(errorId);
      if (!errorNode) return;
      const labelText = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
      clearTimeout(announceTimer);
      announcer.textContent = '';
      announcedField = el;
      // Delay briefly so screen readers finish announcing the newly focused element first.
      announceTimer = window.setTimeout(() => {
        announcer.textContent = labelText + spokenText(errorNode);
      }, 500);
    };

    const isFieldInvalid = (el) => {
      if (supportsUserInvalid) {
        return el.matches(':user-invalid');
      }
      const state = fallbackDirty.get(el);
      if (!state || (!state.hasBlurred && !state.hasSubmitted)) return false;
      return !el.validity.valid;
    };

    const syncAria = (el, announce = false) => {
      if (!el?.matches?.('input, select, textarea')) return;
      const invalid = isFieldInvalid(el);

      if (!supportsUserInvalid) {
        const state = fallbackDirty.get(el);
        const committed = Boolean(state && (state.hasSubmitted || (state.hasInteracted && state.hasBlurred)));
        el.classList.toggle('user-invalid-fallback', committed && !el.validity.valid);
        el.classList.toggle('user-valid-fallback', committed && el.validity.valid);
      }

      if (invalid) {
        if (announce && !announced.has(el)) {
          announceError(el);
          announced.add(el);
        }
        el.setAttribute('aria-invalid', 'true');
        linkError(el, true);
        flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          clearTimeout(announceTimer);
          announcer.textContent = '';
        }
      }
    };

    // Start every field at aria-invalid="false" so empty required fields are not
    // prematurely announced as invalid on load in Firefox/Safari.
    form.querySelectorAll('input, select, textarea').forEach((el) => {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
    });

    const onBlur = (e) => {
      const el = e.target;
      if (!el?.matches?.('input, select, textarea')) return;
      if (!supportsUserInvalid) {
        const state = fallbackDirty.get(el) || { hasInteracted: false, hasBlurred: false, hasSubmitted: false };
        state.hasBlurred = true;
        fallbackDirty.set(el, state);
      }
      syncAria(el, true);
    };

    const onInput = (e) => {
      const el = e.target;
      if (!el?.matches?.('input, select, textarea')) return;
      if (!supportsUserInvalid) {
        const state = fallbackDirty.get(el) || { hasInteracted: false, hasBlurred: false, hasSubmitted: false };
        state.hasInteracted = true;
        fallbackDirty.set(el, state);
      }
      if (el.hasAttribute('aria-invalid')) {
        syncAria(el, false);
      }
    };

    const onChange = (e) => {
      const el = e.target;
      if (!el?.matches?.('input, select, textarea')) return;
      if (!supportsUserInvalid) {
        const state = fallbackDirty.get(el) || { hasInteracted: false, hasBlurred: false, hasSubmitted: false };
        state.hasInteracted = true;
        fallbackDirty.set(el, state);
      }
      syncAria(el, true);
    };

    const onInvalid = (e) => {
      const el = e.target;
      if (!el?.matches?.('input, select, textarea')) return;
      if (!supportsUserInvalid) {
        fallbackDirty.set(el, { hasInteracted: true, hasBlurred: true, hasSubmitted: true });
      }
      // Browser moves focus to the first invalid field, which announces its error.
      announced.add(el);
      syncAria(el, false);
    };

    const onReset = () => {
      window.setTimeout(() => {
        form.querySelectorAll('input, select, textarea').forEach((el) => {
          fallbackDirty.delete(el);
          el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
          syncAria(el, false);
        });
      });
    };

    form.addEventListener('blur', onBlur, true);
    form.addEventListener('input', onInput);
    form.addEventListener('change', onChange, true);
    form.addEventListener('invalid', onInvalid, true);
    form.addEventListener('reset', onReset, true);

    return () => {
      clearTimeout(announceTimer);
      form.removeEventListener('blur', onBlur, true);
      form.removeEventListener('input', onInput);
      form.removeEventListener('change', onChange, true);
      form.removeEventListener('invalid', onInvalid, true);
      form.removeEventListener('reset', onReset, true);
      announcer.remove();
    };
  }, [formRef, resetDepsKey]);
}
