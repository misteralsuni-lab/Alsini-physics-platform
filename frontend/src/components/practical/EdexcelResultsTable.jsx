import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HelpCircle, Trash2 } from 'lucide-react';

export default function EdexcelResultsTable({
  ivMode,
  isAuditMode,
  isLightGates,
  decimals,
  rows,
  rowStatsList,
  recordedRowCount,
  hasAnyTrial,
  hasUncircledAnomaly,
  statusNote,
  highlightedIvValue,
  onSelectIvValue,
  onHighlightRow,
  onToggleExcludeCell,
  onClearRows,
  confirmClear,
  setConfirmClear,
  tutorTrigger,
  onActivateTutorTrigger,
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const resultsTableScrollRef = useRef(null);
  const tableRowRefs = useRef(new Map());

  const scrollRowIntoTableView = useCallback((ivVal) => {
    if (ivVal === null || ivVal === undefined) return;
    const key = Number(ivVal).toFixed(2);
    const rowEl = tableRowRefs.current.get(key);
    const container = resultsTableScrollRef.current;
    if (!rowEl || !container) return;

    // Scroll inside the table container only when it overflows vertically
    if (container.scrollHeight <= container.clientHeight + 2) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior = prefersReduced ? 'auto' : 'smooth';

    const headHeight = container.querySelector('thead')?.offsetHeight || 34;
    const containerRect = container.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const rowTop = rowRect.top - containerRect.top + container.scrollTop;
    const rowBottom = rowTop + rowRect.height;
    const visibleTop = container.scrollTop + headHeight;
    const visibleBottom = container.scrollTop + container.clientHeight;

    if (rowTop < visibleTop) {
      container.scrollTo({ top: Math.max(0, rowTop - headHeight), behavior });
    } else if (rowBottom > visibleBottom) {
      container.scrollTo({ top: Math.max(0, rowBottom - container.clientHeight), behavior });
    }
  }, []);

  useEffect(() => {
    if (isExpanded || highlightedIvValue === null || highlightedIvValue === undefined) return;
    const rafId = requestAnimationFrame(() => {
      scrollRowIntoTableView(highlightedIvValue);
    });
    return () => cancelAnimationFrame(rafId);
  }, [highlightedIvValue, ivMode, isAuditMode, isExpanded, rows, scrollRowIntoTableView]);

  return (
    <section className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden flex flex-col">
      <div className="px-3 py-1.5 border-b border-[#1F1F1F] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <h2
            id="edexcel-results-heading"
            className="font-studio-display text-xs sm:text-[13px] font-semibold text-[#FFFFFF] shrink-0"
          >
            Edexcel Results Table
          </h2>
          <span className="font-studio-mono text-[10px] px-1.5 py-0.5 rounded bg-[#00D4AA]/10 border border-[#00D4AA]/30 text-[#00D4AA] shrink-0">
            {isAuditMode ? 'AO3 Audit Set' : `My Lab Runs (${recordedRowCount}/${rows.length})`}
          </span>
          <p role="status" aria-live="polite" className="text-[11.5px] text-[#C8CDD5] truncate">
            {statusNote}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-studio-mono text-[10.5px] text-[#9CA3AF]">
            {decimals} d.p. ({isLightGates ? 'Light Gates' : 'Stopwatch'})
          </span>
          <div
            role="group"
            aria-label="Results table view mode"
            className="inline-flex items-center rounded-md border border-[#1F1F1F] bg-[#070707] p-0.5"
          >
            <button
              id="edexcel-results-scroll-mode-btn"
              type="button"
              aria-pressed={!isExpanded}
              aria-controls="results-table-scroll"
              title="Compact independent table scrollbar"
              onClick={() => setIsExpanded(false)}
              className={[
                'min-h-[30px] px-2 rounded text-[11px] font-medium transition-colors',
                !isExpanded
                  ? 'bg-[#161B1A] text-[#00D4AA]'
                  : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              Scroll
            </button>
            <button
              id="edexcel-results-expand-toggle"
              type="button"
              aria-pressed={isExpanded}
              aria-controls="results-table-scroll"
              title="Expand all 5 rows"
              onClick={() => setIsExpanded(true)}
              className={[
                'min-h-[30px] px-2 rounded text-[11px] font-medium transition-colors',
                isExpanded
                  ? 'bg-[#161B1A] text-[#00D4AA]'
                  : 'text-[#9CA3AF] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              Expand
            </button>
          </div>
          {!isAuditMode &&
            (!confirmClear ? (
              <button
                type="button"
                disabled={!hasAnyTrial}
                onClick={() => setConfirmClear(true)}
                className="min-h-[34px] px-2 rounded-md bg-[#141414] hover:bg-[#1C1C1C] disabled:opacity-40 border border-[#24262B] text-[11px] font-medium text-[#9CA3AF] hover:text-[#F5F5F5] inline-flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                <span>Clear</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClearRows}
                className="min-h-[34px] px-2 rounded-md bg-[#EF4444]/20 border border-[#EF4444]/50 text-[11px] font-semibold text-[#FCA5A5]"
              >
                Confirm Clear
              </button>
            ))}
          <button
            type="button"
            onClick={() => onActivateTutorTrigger(tutorTrigger)}
            aria-label={`Ask AI Tutor about trials and mean: ${tutorTrigger.label}`}
            title={tutorTrigger.label}
            className={[
              'min-h-[36px] min-w-[36px] rounded-md border inline-flex items-center justify-center transition-colors',
              hasUncircledAnomaly
                ? 'border-[#FF6B35]/55 bg-[#FF6B35]/15 hover:bg-[#FF6B35]/22 text-[#FF6B35]'
                : 'border-[#1F1F1F] bg-[#0D0D0D] hover:border-[#00D4AA]/50 hover:text-[#00D4AA] text-[#9CA3AF]',
            ].join(' ')}
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        id="results-table-scroll"
        ref={resultsTableScrollRef}
        tabIndex={0}
        role="region"
        aria-labelledby="edexcel-results-heading"
        data-expanded={isExpanded ? 'true' : 'false'}
        className={[
          'ramp-trials-table-wrap overflow-x-auto overflow-y-auto overscroll-contain',
          isExpanded ? 'ramp-trials-table-wrap--expanded max-h-none' : 'max-h-[168px]',
        ].join(' ')}
      >
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 bg-[#0D0D0D]">
            <tr className="bg-[#0D0D0D] text-[#FFFFFF] font-studio-mono text-[10.5px]">
              <th
                scope="col"
                className="py-2 px-2.5 border-b border-[#00D4AA] whitespace-nowrap"
              >
                {ivMode === 'distance' ? 'Distance s / m' : 'Ramp height h / m'}
              </th>
              <th
                scope="col"
                className="py-2 px-1.5 border-b border-[#00D4AA] text-center whitespace-nowrap"
              >
                t₁ / s
              </th>
              <th
                scope="col"
                className="py-2 px-1.5 border-b border-[#00D4AA] text-center whitespace-nowrap"
              >
                t₂ / s
              </th>
              <th
                scope="col"
                className="py-2 px-1.5 border-b border-[#00D4AA] text-center whitespace-nowrap"
              >
                t₃ / s
              </th>
              <th
                scope="col"
                className="py-2 px-2 border-b border-[#00D4AA] whitespace-nowrap"
              >
                Mean time / s
              </th>
              <th
                scope="col"
                className="py-2 px-2 border-b border-[#00D4AA] whitespace-nowrap"
              >
                Average speed / m/s
              </th>
              <th
                scope="col"
                className="py-2 px-2 border-b border-[#00D4AA] whitespace-nowrap"
              >
                Acceleration / m/s²
              </th>
            </tr>
          </thead>
          <tbody className="font-studio-mono tabular-nums">
            {rowStatsList.map(({ row, stats }, rowIdx) => {
              const isHighlightedRow =
                highlightedIvValue !== null &&
                Math.abs(row.ivValue - highlightedIvValue) < 1e-4;
              const rowBg = isHighlightedRow
                ? 'bg-[#00D4AA]/15'
                : rowIdx % 2 === 1
                  ? 'bg-[#0D0D0D]'
                  : 'bg-[#050505]';

              return (
                <tr
                  key={row.ivValue}
                  data-active-row={isHighlightedRow ? 'true' : 'false'}
                  ref={(node) => {
                    const key = row.ivValue.toFixed(2);
                    if (node) {
                      tableRowRefs.current.set(key, node);
                    } else {
                      tableRowRefs.current.delete(key);
                    }
                  }}
                  onClick={() => {
                    onHighlightRow(row.ivValue);
                    if (!isExpanded) {
                      scrollRowIntoTableView(row.ivValue);
                    }
                  }}
                  className={[
                    rowBg,
                    'cursor-pointer transition-colors hover:bg-[#141414]',
                    isHighlightedRow ? 'ramp-row-highlighted' : '',
                  ].join(' ')}
                >
                  <th
                    scope="row"
                    className={[
                      'py-0.5 px-2 font-semibold border-b border-[#1F1F1F]',
                      isHighlightedRow
                        ? 'bg-[#09241F] text-[#00D4AA] border-l-2 border-l-[#00D4AA]'
                        : rowIdx % 2 === 1
                          ? 'bg-[#0D0D0D] text-[#FFFFFF] border-l-2 border-l-transparent'
                          : 'bg-[#050505] text-[#FFFFFF] border-l-2 border-l-transparent',
                    ].join(' ')}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectIvValue(row.ivValue);
                      }}
                      className="min-h-[44px] px-1 rounded text-left hover:text-[#00D4AA] transition-colors"
                      aria-label={`Select ${ivMode === 'distance' ? 'distance' : 'ramp height'} ${row.ivValue.toFixed(2)} metres`}
                    >
                      {row.ivValue.toFixed(2)}
                    </button>
                  </th>

                  {[0, 1, 2].map((slotIdx) => {
                    const tr = row.trials[slotIdx];
                    if (!tr) {
                      return (
                        <td
                          key={slotIdx}
                          className="py-1 px-1.5 text-center text-[#6B7280] border-b border-[#1F1F1F]"
                        >
                          -
                        </td>
                      );
                    }
                    const isExcluded = row.excludedIndices.includes(slotIdx);
                    const isSuggested =
                      stats.suggestedAnomalyIndices.includes(slotIdx) || Boolean(tr.causeTag);
                    return (
                      <td
                        key={slotIdx}
                        className="py-0.5 px-1 text-center border-b border-[#1F1F1F]"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleExcludeCell(row.ivValue, slotIdx, 'table');
                          }}
                          aria-pressed={isExcluded}
                          title={
                            tr.causeTag
                              ? `${tr.causeTag}. Tap to circle and omit anomaly.`
                              : 'Tap to circle and omit as an anomaly'
                          }
                          className="min-h-[44px] min-w-[60px] px-1 inline-flex items-center justify-center rounded-md transition-colors"
                        >
                          <span
                            className={[
                              'inline-flex items-center justify-center transition-colors',
                              isExcluded
                                ? 'border-2 border-[#FF6B35] bg-[#FF6B35]/15 text-[#FF6B35] rounded-full px-2 py-0.5 line-through'
                                : isSuggested
                                  ? 'border border-dashed border-[#FF6B35] bg-[#FF6B35]/12 text-[#FFFFFF] rounded-md px-1.5 py-0.5'
                                  : 'border border-[#1F1F1F] bg-[#0A0A0A] text-[#F5F5F5] hover:border-[#00D4AA]/55 rounded-md px-1.5 py-0.5',
                            ].join(' ')}
                          >
                            {tr.timeS.toFixed(decimals)}
                          </span>
                        </button>
                      </td>
                    );
                  })}

                  <td className="py-1 px-2 text-[#00D4AA] font-semibold border-b border-[#1F1F1F] whitespace-nowrap">
                    {stats.meanTimeS !== null ? stats.meanTimeS.toFixed(decimals) : '-'}
                  </td>
                  <td className="py-1 px-2 text-[#F5F5F5] border-b border-[#1F1F1F] whitespace-nowrap">
                    {stats.averageSpeedMs !== null ? stats.averageSpeedMs.toFixed(2) : '-'}
                  </td>
                  <td className="py-1 px-2 text-[#F5F5F5] border-b border-[#1F1F1F] whitespace-nowrap">
                    {stats.accelerationMs2 !== null ? stats.accelerationMs2.toFixed(2) : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
