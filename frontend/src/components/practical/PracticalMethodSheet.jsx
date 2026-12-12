import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import PracticalGuideView from '../lesson/PracticalGuideView';
import ScannableMarkdown from '../lesson/ScannableMarkdown';
import { MEDIA_CONFIG } from '../../lib/practicalMediaConfig';

const SPEC_ONLY_EQUATIONS_MD = `
$$\\text{average speed} = \\dfrac{\\text{distance moved}}{\\text{time taken}} \\qquad a = \\dfrac{v - u}{t} \\qquad v^2 = u^2 + 2as$$
`;

/**
 * Layer 5 ("Method Sheet"): Native modal <dialog> study sheet combining
 * the Sculta CAD orthographic blueprint, strict Spec 1.4/1.6/1.10 equations,
 * and existing static PracticalGuideView content.
 *
 * Uses native HTMLDialogElement.showModal() + closedby="any" (with pointer
 * light-dismiss fallback for browsers lacking closedBy) per Modern Web Guidance.
 */
export default function PracticalMethodSheet({
  isOpen = false,
  onClose,
  practicalResource = null,
  chapterTitle = 'Movement and Position',
  isTeacherMode = false,
  onSyncTutor,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Progressive-enhancement click-outside light-dismiss fallback for browsers without closedBy
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined') return undefined;
    if ('closedBy' in HTMLDialogElement.prototype) return undefined;

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const handleCloseEvent = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    onClose?.();
  };

  return (
    <dialog
      ref={dialogRef}
      id="practical-method-sheet-dialog"
      aria-labelledby="method-sheet-title"
      {...{ closedby: 'any' }}
      onClose={handleCloseEvent}
      className="method-sheet-dialog w-[min(94vw,64rem)] max-h-[90dvh] m-auto p-0 bg-[#0D0D0D] text-[#F5F5F5] border border-[#1F1F1F] rounded-xl overflow-hidden shadow-2xl"
    >
      <div className="flex flex-col max-h-[90dvh]">
        <header className="px-4 py-3 bg-[#0A0A0A] border-b border-[#1F1F1F] flex items-center justify-between gap-3 shrink-0">
          <div>
            <span className="font-studio-mono text-[10.5px] uppercase tracking-wider text-[#00D4AA]">
              {isTeacherMode ? 'Edexcel 4XPH1 Practical Reference' : 'Practical Reference'}
            </span>
            <h1 id="method-sheet-title" className="font-studio-display text-base font-semibold text-white">
              Investigating Motion on a Ramp: Method Sheet
            </h1>
          </div>
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close('close')}
            className="min-h-[44px] px-3 rounded-md bg-[#141414] hover:bg-[#1C1C1C] border border-[#24262B] text-xs font-medium text-[#E5E7EB] inline-flex items-center gap-1.5"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Close (Esc)</span>
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5 scrollbar-thin">
          {/* Orthographic Sculta CAD Blueprint */}
          <section className="bg-[#07090D] border border-[#1F1F1F] rounded-lg p-3">
            <div className="font-studio-mono text-[10.5px] uppercase tracking-wider text-[#A79BFF] mb-2">
              Apparatus Orthographic Blueprint (Sculta CAD)
            </div>
            <img
              src={MEDIA_CONFIG.blueprintSvg}
              alt="Orthographic CAD blueprint of the ramp, support blocks, vertical ruler, 90 degree set square, and optical light gates"
              width="1200"
              height="680"
              className="w-full h-auto block rounded"
            />
          </section>

          {/* Key Equations Box */}
          <section className="bg-[#0A0A0A] border border-[#1F1F1F] rounded-lg p-3.5 space-y-1.5">
            <div className="font-studio-mono text-[10.5px] uppercase tracking-wider text-[#00D4AA]">
              {isTeacherMode ? 'Specification Equations (Spec 1.4, 1.6, 1.10)' : 'Key Equations'}
            </div>
            <ScannableMarkdown>{SPEC_ONLY_EQUATIONS_MD}</ScannableMarkdown>
            <p className="text-xs text-[#8A8F98]">
              {isTeacherMode
                ? 'Graphical methods: acceleration equals the gradient of a velocity-time graph (Spec 1.8), and distance moved equals the area under a velocity-time graph (Spec 1.9).'
                : 'Graphical methods: acceleration equals the gradient of a velocity-time graph, and distance moved equals the area under a velocity-time graph.'}
            </p>
          </section>

          {/* Existing Static PracticalGuideView Content */}
          <div className="border-t border-[#1F1F1F] pt-2">
            <PracticalGuideView
              practicalResource={practicalResource}
              chapterTitle={chapterTitle}
              isTeacherMode={isTeacherMode}
              onSyncTutor={onSyncTutor}
              hideMilestoneNotice={true}
            />
          </div>
        </div>
      </div>
    </dialog>
  );
}
