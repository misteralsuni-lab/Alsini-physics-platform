import React, { useEffect, useRef } from 'react';
import {
  Play,
  RotateCcw,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  Layers,
} from 'lucide-react';

/**
 * True Full Screen theater overlay for BOTH the Ramp Bench (2D SVG / 3D Classic / 3D CAD)
 * and the Step 3 Exam Grid. Uses native HTMLDialogElement.showModal() + closedby="any"
 * (with pointer light-dismiss fallback) and CSS overscroll-behavior: contain per
 * Modern Web Guidance.
 */
export default function RampFullscreenOverlay({
  isOpen = false,
  mode = 'ramp', // 'ramp' | 'exam_grid'
  onClose,
  title = 'Ramp Bench: Full Screen',
  subtitle = '',
  variant = 'b',
  onSwitchVariant,
  ivMode = 'distance',
  activeIvValue = 0.8,
  ivPresets = [],
  onSelectIvValue,
  isAuditMode = false,
  auditSetupValid = true,
  auditSetupFixedCount = 0,
  timingMode = 'stopwatch',
  isRunning = false,
  onReleaseCar,
  onResetRun,
  currentMotion,
  statusNote = '',
  children,
}) {
  const dialogRef = useRef(null);
  const isLightGates = timingMode === 'light_gates';
  const decimals = isLightGates ? 3 : 2;

  const currentIdx = ivPresets.findIndex((val) => Math.abs(val - activeIvValue) < 1e-4);
  const canStepPrev = currentIdx > 0;
  const canStepNext = currentIdx >= 0 && currentIdx < ivPresets.length - 1;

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
      id={mode === 'exam_grid' ? 'examgrid-fullscreen-dialog' : 'ramp-fullscreen-dialog'}
      aria-labelledby="ramp-fullscreen-title"
      {...{ closedby: 'any' }}
      onClose={handleCloseEvent}
      className="ramp-fullscreen-dialog w-[min(98dvw,1600px)] h-[min(94dvh,960px)] max-w-none max-h-none m-auto p-0 bg-[#050505] text-[#F5F5F5] border border-[#1F1F1F] rounded-xl overflow-hidden shadow-2xl"
    >
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Slim Theater Header */}
        <header className="shrink-0 px-3 py-2 bg-[#0A0A0A] border-b border-[#1F1F1F] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1
              id="ramp-fullscreen-title"
              className="font-studio-display text-sm font-semibold text-white whitespace-nowrap"
            >
              {title}
            </h1>
            {subtitle && (
              <span className="hidden sm:inline-flex items-center font-studio-mono text-[11px] text-[#00D4AA] bg-[#00D4AA]/10 border border-[#00D4AA]/25 px-2 py-0.5 rounded">
                {subtitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {mode === 'ramp' && onSwitchVariant && (
              <label
                htmlFor="fullscreen-view-select"
                className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF]"
              >
                <Layers className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                <span className="hidden sm:inline">View</span>
                <select
                  id="fullscreen-view-select"
                  value={variant}
                  onChange={(e) => onSwitchVariant(e.target.value)}
                  className="min-h-[34px] px-2 rounded-md bg-[#050505] border border-[#1F1F1F] hover:border-[#00D4AA]/50 text-xs font-medium text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]"
                >
                  <option value="a">2D SVG</option>
                  <option value="b">3D Classic</option>
                  <option value="c">3D CAD (Sculta)</option>
                </select>
              </label>
            )}

            <button
              type="button"
              id="ramp-fullscreen-close-btn"
              autoFocus
              onClick={() => dialogRef.current?.close('exit')}
              className="min-h-[36px] px-3 rounded-md bg-[#141414] hover:bg-[#1C1C1C] border border-[#00D4AA]/45 text-xs font-medium text-[#00D4AA] inline-flex items-center gap-1.5 transition-colors"
            >
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exit Full Screen (Esc)</span>
            </button>
          </div>
        </header>

        {/* Full 16:9 Theater Stage */}
        <div className="flex-1 min-h-0 p-2 sm:p-3 bg-[#050505] flex flex-col items-center justify-center overflow-hidden">
          {mode === 'ramp' ? (
            <div className="relative w-full h-full max-w-full max-h-full flex items-center justify-center">
              <div className="relative w-full h-full aspect-[16/9] max-h-full ramp-stage-panel">
                {isOpen ? children : null}
              </div>
            </div>
          ) : (
            <div className="w-full h-full min-h-0 flex flex-col">
              {isOpen ? children : null}
            </div>
          )}
        </div>

        {/* Slim Bottom Action Bar (Ramp mode: IV stepper, Release Car, Reset + telemetry) */}
        {mode === 'ramp' && (
          <div className="shrink-0 bg-[#0A0A0A] border-t border-[#1F1F1F]">
            <div className="h-[2px] w-full bg-[#1A1A1A] overflow-hidden">
              <div
                className="h-full bg-[#00D4AA]"
                style={{ width: `${Math.round((currentMotion?.progress || 0) * 100)}%` }}
              />
            </div>
            <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {!isAuditMode && ivPresets.length > 0 && (
                  <div
                    role="group"
                    aria-label="Full screen independent variable stepper"
                    className="inline-flex items-center gap-1 bg-[#050505] border border-[#1F1F1F] rounded-md px-1 py-0.5"
                  >
                    <span className="font-studio-mono text-[11px] font-semibold text-[#00D4AA] px-1">
                      {ivMode === 'height' ? 'h:' : 's:'}
                    </span>
                    <button
                      type="button"
                      disabled={!canStepPrev}
                      onClick={() => canStepPrev && onSelectIvValue?.(ivPresets[currentIdx - 1])}
                      aria-label="Previous preset value"
                      className="min-h-[32px] min-w-[32px] rounded bg-[#0D0D0D] hover:bg-[#161616] disabled:opacity-35 text-[#E5E7EB] inline-flex items-center justify-center transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-studio-mono tabular-nums text-xs font-semibold text-white px-1.5 min-w-[3.4rem] text-center">
                      {activeIvValue.toFixed(2)}m
                    </span>
                    <button
                      type="button"
                      disabled={!canStepNext}
                      onClick={() => canStepNext && onSelectIvValue?.(ivPresets[currentIdx + 1])}
                      aria-label="Next preset value"
                      className="min-h-[32px] min-w-[32px] rounded bg-[#0D0D0D] hover:bg-[#161616] disabled:opacity-35 text-[#E5E7EB] inline-flex items-center justify-center transition-colors"
                    >
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onReleaseCar}
                  disabled={isRunning || (isAuditMode && !auditSetupValid)}
                  className="min-h-[36px] px-3.5 rounded-md bg-[#00D4AA] hover:bg-[#00E5B8] disabled:opacity-45 disabled:cursor-not-allowed text-[#050505] font-studio-display text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>
                    {isRunning
                      ? 'Running...'
                      : isAuditMode && !auditSetupValid
                        ? `Fix ${2 - auditSetupFixedCount} Flaw${2 - auditSetupFixedCount === 1 ? '' : 's'} First`
                        : 'Release Car'}
                  </span>
                </button>

                {!isAuditMode && (
                  <button
                    type="button"
                    onClick={onResetRun}
                    className="min-h-[36px] px-2.5 rounded-md bg-[#141414] hover:bg-[#1C1C1C] border border-[#24262B] text-xs font-medium text-[#E5E7EB] inline-flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 min-w-0 text-[11px]">
                <p className="hidden md:block text-[#9CA3AF] truncate max-w-[340px]">
                  {statusNote}
                </p>
                <div className="font-studio-mono tabular-nums flex items-center gap-2.5 shrink-0">
                  <span className="text-[#00D4AA]">
                    t = {(currentMotion?.t ?? 0).toFixed(decimals)} s
                  </span>
                  <span className="text-[#F5F5F5]">
                    s = {(currentMotion?.s ?? 0).toFixed(2)} m
                  </span>
                  <span className="text-[#C8CDD5]">
                    v = {(currentMotion?.v ?? 0).toFixed(2)} m/s
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
