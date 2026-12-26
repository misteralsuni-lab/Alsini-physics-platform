import React, { useState, useEffect, useRef, useId } from 'react';
import { Play, Pause, RotateCcw, Compass, Sparkles, ArrowLeftRight } from 'lucide-react';
import { buildSafeInteractiveState } from '../../lib/kinematicsMath';

/**
 * Compute (x, y) position in metres along an 8 m × 4 m classroom loop
 * (perimeter = 24 m), starting and ending at (0, 0).
 */
function classroomLoopPosition(distanceM) {
  const d = Math.max(0, Math.min(24, distanceM));
  if (d <= 8) return { x: d, y: 0, side: 'North wall (East)' };
  if (d <= 12) return { x: 8, y: d - 8, side: 'East wall (South)' };
  if (d <= 20) return { x: 8 - (d - 12), y: 4, side: 'South wall (West)' };
  return { x: 0, y: 4 - (d - 20), side: 'West wall (North)' };
}

/**
 * Demo #1: Full-width Classroom Loop — Distance vs. Displacement (0..24 m).
 */
export function ClassroomLoopDemo({ block, onSyncTutor, calmVariant = false }) {
  const arrowId = `disp-arrow-${useId().replace(/:/g, '')}`;
  const [loopDist, setLoopDist] = useState(12);
  const [isWalking, setIsWalking] = useState(false);
  const rafRef = useRef(null);
  const lastTsRef = useRef(null);

  useEffect(() => {
    if (!isWalking) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
      return;
    }
    const tick = (ts) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dt = (ts - lastTsRef.current) / 1000;
      lastTsRef.current = ts;
      setLoopDist((prev) => {
        const next = prev + dt * 4.5;
        if (next >= 24) {
          setIsWalking(false);
          return 24;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isWalking]);

  const pos = classroomLoopPosition(loopDist);
  const isBackAtStart = loopDist >= 23.95;
  const displacementM = isBackAtStart ? 0 : Math.hypot(pos.x, pos.y);
  const distText = loopDist.toFixed(1);
  const dispText = displacementM.toFixed(1);

  // Map 8 m x 4 m room cleanly (compact height in calmVariant to fit 1366x768 above sticky footer)
  const svgH = calmVariant ? 170 : 210;
  const mapX = (mx) => 92 + (mx / 8) * 376;
  const mapY = (my) => (calmVariant ? 26 + (my / 4) * 96 : 40 + (my / 4) * 116);
  const startX = mapX(0);
  const startY = mapY(0);
  const endX = mapX(pos.x);
  const endY = mapY(pos.y);
  const vecLen = Math.hypot(endX - startX, endY - startY);
  const tipTrim = Math.min(9, Math.max(0, vecLen - 12));
  const arrowEndX = vecLen > 0.1 ? endX - ((endX - startX) / vecLen) * tipTrim : endX;
  const arrowEndY = vecLen > 0.1 ? endY - ((endY - startY) / vecLen) * tipTrim : endY;

  const walkedPoints = [`${mapX(0)},${mapY(0)}`];
  if (loopDist > 0) {
    if (loopDist <= 8) {
      walkedPoints.push(`${mapX(pos.x)},${mapY(pos.y)}`);
    } else if (loopDist <= 12) {
      walkedPoints.push(`${mapX(8)},${mapY(0)}`, `${mapX(pos.x)},${mapY(pos.y)}`);
    } else if (loopDist <= 20) {
      walkedPoints.push(
        `${mapX(8)},${mapY(0)}`,
        `${mapX(8)},${mapY(4)}`,
        `${mapX(pos.x)},${mapY(pos.y)}`
      );
    } else {
      walkedPoints.push(
        `${mapX(8)},${mapY(0)}`,
        `${mapX(8)},${mapY(4)}`,
        `${mapX(0)},${mapY(4)}`,
        `${mapX(pos.x)},${mapY(pos.y)}`
      );
    }
  }

  const handleAskTutor = () => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      blockId: block?.id || null,
      blockSlug: block?.slug || 'distance-time-and-speed',
      specRefs: block?.spec_refs || ['1.3', '1.4'],
      mode: 'lesson',
      formulaRef: 'ch1.average_speed',
    });

    const starterPrompt =
      isBackAtStart || loopDist < 0.05
        ? 'Why is my displacement 0 m after walking 24 m?'
        : `My Classroom Loop shows distance ${distText} m and displacement ${dispText} m. Why is my displacement 0 m after walking 24 m?`;

    onSyncTutor(telemetry, {
      label: `Classroom Loop · Distance ${distText} m · Displacement ${dispText} m`,
      teacherLabel: `Classroom Loop · Distance ${distText} m · Displacement ${dispText} m · Spec 1.3–1.4`,
      detail: `Current loop values: Distance = ${distText} m, Displacement = ${dispText} m (${pos.side}).`,
      formulaRef: 'ch1.average_speed',
      specRef: '1.3–1.4',
      suggestedPrompt: starterPrompt,
    });
  };

  return (
    <section
      aria-label="Classroom loop distance versus displacement demo"
      className="w-full bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2.5">
        <div>
          {!calmVariant && (
            <p className="font-studio-mono text-[10px] uppercase tracking-[0.08em] text-[#00D4AA]">
              Interactive Visual Demo 1
            </p>
          )}
          <h3 className="font-studio-display text-[15px] font-medium text-[#F5F5F5]">
            Distance vs. Displacement (Classroom Loop)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (loopDist >= 23.95) setLoopDist(0);
              setIsWalking((prev) => !prev);
            }}
            aria-label={isWalking ? 'Pause classroom walk' : 'Walk classroom loop'}
            className={
              calmVariant
                ? 'min-h-[2.25rem] px-3.5 rounded-md bg-[#00D4AA] hover:bg-[#00B894] text-[#050505] text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150'
                : 'h-7 px-2.5 rounded-md bg-[#141414] border border-white/[0.1] hover:border-[#00D4AA]/40 text-[#F5F5F5] text-xs font-medium flex items-center gap-1.5 transition-colors duration-150'
            }
          >
            {isWalking ? (
              <>
                <Pause className={`w-3.5 h-3.5 ${calmVariant ? '' : 'text-[#00D4AA]'}`} aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className={`w-3.5 h-3.5 ${calmVariant ? '' : 'text-[#00D4AA]'}`} aria-hidden="true" />
                <span>Walk</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsWalking(false);
              setLoopDist(0);
            }}
            aria-label="Reset classroom walk"
            className={`${calmVariant ? 'w-9 h-9' : 'w-7 h-7'} rounded-md bg-[#141414] border border-white/[0.08] hover:border-white/[0.18] text-[#9CA3AF] hover:text-[#F5F5F5] flex items-center justify-center transition-colors duration-150`}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {!calmVariant && (
            <button
              type="button"
              onClick={handleAskTutor}
              className="h-7 px-2.5 rounded-md bg-[#00D4AA]/12 border border-[#00D4AA]/35 hover:bg-[#00D4AA]/20 text-[11.5px] font-medium text-[#00D4AA] flex items-center gap-1.5 transition-colors duration-150"
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>Ask the Tutor</span>
            </button>
          )}
        </div>
      </div>

      <div className={calmVariant ? 'p-3 sm:p-4 space-y-2.5' : 'p-4 sm:p-5 space-y-4'}>
        {calmVariant && (
          <p className="text-[0.875rem] text-[#C8CDD5] leading-snug m-0">
            {isBackAtStart ? (
              <>Back at start: you walked <strong className="text-[var(--calm-cta,#00D4AA)]">24.0 m</strong> around the room, yet straight-line <strong className="text-[#FF6B35]">displacement</strong> is <strong className="text-[#FF6B35]">0.0 m</strong>.</>
            ) : (
              <>Walk a <strong className="text-[#F5F5F5]">24 m</strong> classroom loop back to start: <strong className="text-[var(--calm-cta,#00D4AA)]">distance</strong> adds up along the path, while <strong className="text-[#FF6B35]">displacement</strong> is the straight arrow from Start.</>
            )}
          </p>
        )}

        <svg
          viewBox={`0 0 560 ${svgH}`}
          role="img"
          aria-label={`Classroom loop diagram showing distance ${distText} metres and displacement ${dispText} metres`}
          className={`w-full h-auto bg-[#050505] border border-white/[0.06] rounded-md ${calmVariant ? 'max-h-[196px]' : ''}`}
        >
          <defs>
            <marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
              <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--calm-alert, #FF6B35)" />
            </marker>
          </defs>

          {/* Room outline */}
          <rect x={startX} y={startY} width={376} height={calmVariant ? 96 : 116} fill="none" stroke="var(--calm-plot-axis, rgba(255,255,255,0.12))" strokeDasharray="4 4" strokeWidth="1.2" />
          {/* Wall length labels */}
          <text x={280} y={calmVariant ? 17 : 26} textAnchor="middle" fill="var(--calm-plot-label, #9CA3AF)" fontSize="11" fontFamily="JetBrains Mono, monospace">
            8 m
          </text>
          <text x={482} y={calmVariant ? 78 : 102} textAnchor="start" fill="var(--calm-plot-label, #9CA3AF)" fontSize="11" fontFamily="JetBrains Mono, monospace">
            4 m
          </text>

          {/* Walked path (Distance) */}
          <polyline points={walkedPoints.join(' ')} fill="none" stroke="var(--calm-cta, #00D4AA)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

          {/* Straight-line displacement vector with directional arrowhead */}
          {displacementM > 0.15 && (
            <line
              x1={startX}
              y1={startY}
              x2={arrowEndX}
              y2={arrowEndY}
              stroke="var(--calm-alert, #FF6B35)"
              strokeWidth="2.4"
              strokeDasharray="6 3"
              markerEnd={`url(#${arrowId})`}
            />
          )}

          {/* Start mark */}
          <circle cx={startX} cy={startY} r="5.5" fill="var(--calm-ground, #050505)" stroke="var(--calm-heading, #F5F5F5)" strokeWidth="1.5" />
          <text x={startX - 8} y={startY - 10} fill="var(--calm-plot-label, #9CA3AF)" fontSize="10" fontFamily="JetBrains Mono, monospace">
            START
          </text>

          {/* Student walker dot */}
          <circle cx={endX} cy={endY} r="6.5" fill="var(--calm-cta, #00D4AA)" />
          <circle cx={endX} cy={endY} r="11" fill="var(--calm-cta, #00D4AA)" fillOpacity="0.18" />

          {/* Legend */}
          <line x1={92} y1={calmVariant ? 152 : 188} x2={116} y2={calmVariant ? 152 : 188} stroke="var(--calm-cta, #00D4AA)" strokeWidth="3" />
          <text x={124} y={calmVariant ? 156 : 192} fill="var(--calm-plot-label, #9CA3AF)" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">
            Walked Path (Distance)
          </text>
          <line x1={296} y1={calmVariant ? 152 : 188} x2={320} y2={calmVariant ? 152 : 188} stroke="var(--calm-alert, #FF6B35)" strokeWidth="2.2" strokeDasharray="5 3" />
          <text x={328} y={calmVariant ? 156 : 192} fill="var(--calm-plot-label, #9CA3AF)" fontSize="11" fontFamily="IBM Plex Sans, sans-serif">
            Start → Now (Displacement)
          </text>
        </svg>

        {/* Scrub slider + preset positions */}
        <div className={calmVariant ? 'space-y-2' : 'space-y-3'}>
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="classroom-loop-slider" className="font-studio-mono text-[11px] text-[#9CA3AF] shrink-0">
              Walk Position
            </label>
            <input
              id="classroom-loop-slider"
              type="range"
              min={0}
              max={24}
              step={0.2}
              value={loopDist}
              style={{ '--slider-pct': `${(loopDist / 24) * 100}%` }}
              onChange={(e) => {
                setIsWalking(false);
                setLoopDist(Number(e.target.value));
              }}
              className="flex-1 min-w-[160px] accent-[#00D4AA] cursor-pointer"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              {[
                { label: '0 m', val: 0 },
                { label: '12 m (Halfway)', val: 12 },
                { label: '24 m (Full Loop)', val: 24 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setIsWalking(false);
                    setLoopDist(preset.val);
                  }}
                  className={[
                    'px-2.5 py-1 rounded border font-studio-mono text-[11px] transition-colors',
                    Math.abs(loopDist - preset.val) < 0.25
                      ? 'bg-[#00D4AA]/12 border-[#00D4AA]/40 text-[#00D4AA]'
                      : 'bg-[#141414] border-white/[0.08] hover:border-[#00D4AA]/40 text-[#9CA3AF] hover:text-[#F5F5F5]',
                  ].join(' ')}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="px-3.5 py-2 rounded-md bg-[#050505] border border-[#00D4AA]/25">
              <div className="font-studio-mono text-[0.6875rem] uppercase text-[#9CA3AF]">
                Distance (Scalar)
              </div>
              <div className="font-studio-mono tabular-nums text-[1rem] font-medium text-[#00D4AA]">
                {distText} m
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-md bg-[#050505] border border-[#FF6B35]/25">
              <div className="font-studio-mono text-[0.6875rem] uppercase text-[#9CA3AF]">
                Displacement (Vector)
              </div>
              <div className="font-studio-mono tabular-nums text-[1rem] font-medium text-[#FF6B35]">
                {dispText} m
              </div>
            </div>
          </div>

          {!calmVariant && (
            <p className="text-[0.875rem] text-[#D1D5DB] leading-relaxed">
              {isBackAtStart ? (
                <>
                  Back at the starting mark! You walked <strong className="text-[#F5F5F5]">24.0 m</strong> of total path, yet your straight-line displacement from start to finish is <strong className="text-[#FF6B35]">0.0 m</strong>.
                </>
              ) : (
                <>
                  Distance keeps adding up along the path; displacement only measures the straight line from <strong className="text-[#F5F5F5]">START</strong> to where you are now.
                </>
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Demo #2: Full-width Strictly 1D Horizontal Direction Demo (East <-> West)
 * with signed vector readout (+5 m East <-> -5 m West) and plain scalar distance (5 m).
 */
export function BlindfoldDirectionDemo({ block, onSyncTutor, calmVariant = false }) {
  const [instructionMode, setInstructionMode] = useState('vector'); // 'scalar' | 'vector'
  const [travelDirection, setTravelDirection] = useState('east'); // 'east' | 'west'

  const isEast = travelDirection === 'east';
  const signedDisplacement = isEast ? '+5 m East' : '-5 m West';
  const signedVelocity = isEast ? '+5.0 m/s East' : '-5.0 m/s West';

  const handleAskTutor = () => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      blockId: block?.id || null,
      blockSlug: block?.slug || 'distance-time-and-speed',
      specRefs: block?.spec_refs || ['1.3', '1.4'],
      mode: 'lesson',
      formulaRef: 'ch1.average_speed',
    });
    onSyncTutor(telemetry, {
      label: `1D Direction · Distance 5 m · Vector ${signedDisplacement}`,
      teacherLabel: `Scalar vs. Vector (${signedDisplacement}) · Spec 1.3–1.4`,
      detail: `Distance stays plain 5 m while displacement flips between +5 m East and -5 m West.`,
      formulaRef: 'ch1.average_speed',
      specRef: '1.3–1.4',
      suggestedPrompt:
        'Why does displacement change from +5 m East to -5 m West when I flip direction, while distance stays 5 m?',
    });
  };

  return (
    <section
      aria-label="One-dimensional scalar versus vector direction demo"
      className="w-full bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-2.5">
        <div>
          {!calmVariant && (
            <p className="font-studio-mono text-[0.6875rem] uppercase tracking-[0.08em] text-[#A79BFF]">
              Interactive Visual Demo 2
            </p>
          )}
          <h3 className="font-studio-display text-[0.9375rem] font-medium text-[#F8FAFC]">
            Scalar vs. Vector &amp; Speed vs. Velocity (1D Line)
          </h3>
        </div>

        {!calmVariant && (
          <button
            type="button"
            onClick={handleAskTutor}
            className="h-7 px-2.5 rounded-md bg-[#00D4AA]/12 border border-[#00D4AA]/35 hover:bg-[#00D4AA]/20 text-[11.5px] font-medium text-[#00D4AA] flex items-center gap-1.5 transition-colors duration-150"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>Ask the Tutor</span>
          </button>
        )}
      </div>

      <div className={calmVariant ? 'p-3 sm:p-4 space-y-3' : 'p-4 sm:p-5 space-y-4'}>
        {calmVariant && (
          <p className="text-[0.875rem] text-[#C8CDD5] leading-snug m-0">
            Guiding a blindfolded friend: <strong className="text-[#F5F5F5]">&ldquo;walk 5 m&rdquo;</strong> gives magnitude only (scalar), while <strong className="text-[#00D4AA]">&ldquo;walk +5 m East&rdquo;</strong> gives magnitude and direction (vector).
          </p>
        )}
        {/* Mode + 1D Direction Flip Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 bg-[#050505] p-1 rounded-md border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setInstructionMode('scalar')}
              aria-pressed={instructionMode === 'scalar'}
              className={[
                'py-1.5 px-3 rounded text-xs font-medium transition-colors duration-150',
                instructionMode === 'scalar'
                  ? 'bg-[#141414] text-[#F5F5F5] border border-white/[0.12]'
                  : 'text-[#8A8F98] hover:text-[#F5F5F5] border border-transparent',
              ].join(' ')}
            >
              “Walk 5 m” (Scalar)
            </button>
            <button
              type="button"
              onClick={() => setInstructionMode('vector')}
              aria-pressed={instructionMode === 'vector'}
              className={[
                'py-1.5 px-3 rounded text-xs font-medium transition-colors duration-150',
                instructionMode === 'vector'
                  ? 'bg-[#141414] text-[#00D4AA] border border-[#00D4AA]/35'
                  : 'text-[#8A8F98] hover:text-[#F5F5F5] border border-transparent',
              ].join(' ')}
            >
              “Walk {signedDisplacement}” (Vector)
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setInstructionMode('vector');
              setTravelDirection((d) => (d === 'east' ? 'west' : 'east'));
            }}
            className="h-8 px-3 rounded-md bg-[#141414] border border-white/[0.12] hover:border-[#00D4AA]/45 text-xs font-studio-mono text-[#F5F5F5] flex items-center gap-2 transition-colors duration-150"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
            <span>Flip Direction ({isEast ? 'East → West' : 'West → East'})</span>
          </button>
        </div>

        {/* Strictly 1D Horizontal Axis SVG (West <-> East) */}
        <div className="space-y-1.5">
          <svg
            viewBox="0 0 560 156"
            role="img"
            aria-label={
              instructionMode === 'scalar'
                ? 'One-dimensional horizontal line showing scalar distance 5 metres with ambiguous East or West direction'
                : `One-dimensional horizontal vector showing ${signedDisplacement} from Start`
            }
            className="w-full h-auto bg-[#050505] border border-white/[0.06] rounded-md"
          >
            {/* Horizontal 1D number line */}
            <line x1="56" y1="84" x2="504" y2="84" stroke="var(--calm-plot-axis, rgba(255,255,255,0.2))" strokeWidth="1.5" />

            {/* Tick marks at -5 m, 0, +5 m */}
            <line x1="112" y1="76" x2="112" y2="92" stroke="var(--calm-plot-axis, rgba(255,255,255,0.28))" strokeWidth="1.5" />
            <line x1="280" y1="72" x2="280" y2="96" stroke="var(--calm-heading, #F5F5F5)" strokeWidth="1.8" />
            <line x1="448" y1="76" x2="448" y2="92" stroke="var(--calm-plot-axis, rgba(255,255,255,0.28))" strokeWidth="1.5" />

            {/* Axis end labels */}
            <text x="48" y="88" textAnchor="end" fill="var(--calm-plot-label, #9CA3AF)" fontSize="11" fontFamily="JetBrains Mono, monospace">
              W (−)
            </text>
            <text x="512" y="88" textAnchor="start" fill="var(--calm-plot-label, #9CA3AF)" fontSize="11" fontFamily="JetBrains Mono, monospace">
              E (+)
            </text>

            {/* Position ticks */}
            <text x="112" y="114" textAnchor="middle" fill="var(--calm-plot-label, #9CA3AF)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
              -5 m
            </text>
            <text x="280" y="114" textAnchor="middle" fill="var(--calm-heading, #E2E6EC)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
              0 (START)
            </text>
            <text x="448" y="114" textAnchor="middle" fill="var(--calm-plot-label, #9CA3AF)" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
              +5 m
            </text>

            {instructionMode === 'scalar' ? (
              <>
                <line x1="280" y1="56" x2="122" y2="56" stroke="var(--calm-tertiary, #6C5CE7)" strokeWidth="2.5" strokeDasharray="6 4" />
                <polygon points="112,56 126,49 126,63" fill="var(--calm-tertiary, #6C5CE7)" />
                <line x1="280" y1="56" x2="438" y2="56" stroke="var(--calm-tertiary, #6C5CE7)" strokeWidth="2.5" strokeDasharray="6 4" />
                <polygon points="448,56 434,49 434,63" fill="var(--calm-tertiary, #6C5CE7)" />
                <text x="280" y="34" textAnchor="middle" fill="var(--calm-tertiary, #A79BFF)" fontSize="12" fontFamily="JetBrains Mono, monospace">
                  5 m West or 5 m East? (Magnitude only: 5 m)
                </text>
              </>
            ) : isEast ? (
              <>
                <line x1="280" y1="56" x2="436" y2="56" stroke="var(--calm-cta, #00D4AA)" strokeWidth="3.5" strokeLinecap="round" />
                <polygon points="448,56 432,48 432,64" fill="var(--calm-cta, #00D4AA)" />
                <text x="364" y="36" textAnchor="middle" fill="var(--calm-cta, #00D4AA)" fontSize="13" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                  +5 m East
                </text>
              </>
            ) : (
              <>
                <line x1="280" y1="56" x2="124" y2="56" stroke="var(--calm-alert, #FF6B35)" strokeWidth="3.5" strokeLinecap="round" />
                <polygon points="112,56 128,48 128,64" fill="var(--calm-alert, #FF6B35)" />
                <text x="196" y="36" textAnchor="middle" fill="var(--calm-alert, #FF6B35)" fontSize="13" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                  -5 m West
                </text>
              </>
            )}

            {/* Origin dot */}
            <circle cx="280" cy="84" r="5" fill="var(--calm-heading, #F5F5F5)" stroke="var(--calm-ground, #050505)" strokeWidth="1.5" />
          </svg>

          <p className="text-[12px] text-[#8A8F98]">
            Same rule applies to North/South.
          </p>
        </div>

        {/* Distance vs. Displacement + Speed vs. Velocity Readouts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-studio-mono tabular-nums">
          <div className="px-3.5 py-2.5 rounded-md bg-[#050505] border border-white/[0.08] space-y-1">
            <span className="text-[#9CA3AF] block text-[0.6875rem] uppercase">
              Distance (Scalar)
            </span>
            <span className="text-[1rem] font-medium text-[#F8FAFC] block">5 m</span>
            <span className="text-[0.75rem] font-studio-sans text-[#A1A9B7] block">
              Always plain magnitude, never signed.
            </span>
          </div>

          <div
            className={[
              'px-3.5 py-2.5 rounded-md bg-[#050505] border space-y-1',
              isEast ? 'border-[#00D4AA]/30' : 'border-[#FF6B35]/30',
            ].join(' ')}
          >
            <span className="text-[#9CA3AF] block text-[0.6875rem] uppercase">
              Displacement (Vector)
            </span>
            <span
              className={[
                'text-[1rem] font-medium block',
                isEast ? 'text-[#00D4AA]' : 'text-[#FF6B35]',
              ].join(' ')}
            >
              {signedDisplacement}
            </span>
            <span className="text-[0.75rem] font-studio-sans text-[#A1A9B7] block">
              Sign + direction flip when motion reverses.
            </span>
          </div>
        </div>

        {/* Compact Speed vs. Velocity parallel strip */}
        <div className="p-3 rounded-md bg-[#050505] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-[12px] font-studio-mono tabular-nums">
          <div className="flex items-center gap-2 text-[#D1D5DB] font-studio-sans">
            <Compass className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} aria-hidden="true" />
            <span className="font-medium">Same idea for rate of motion:</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[#9CA3AF]">
              Speed (Scalar): <strong className="text-[#F5F5F5] font-medium">5.0 m/s</strong>
            </span>
            <span className="text-white/15" aria-hidden="true">|</span>
            <span className="text-[#9CA3AF]">
              Velocity (Vector):{' '}
              <strong className={isEast ? 'text-[#00D4AA] font-medium' : 'text-[#FF6B35] font-medium'}>
                {signedVelocity}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Full-width wrapper: renders a single demo (for Slide Mode) or stacks both
 * vertically at full width (for View as Page mode). Never side-by-side.
 */
export default function FoundationDemos({ block, onSyncTutor, variant = 'all', calmVariant = false }) {
  if (variant === 'classroom-loop') {
    return <ClassroomLoopDemo block={block} onSyncTutor={onSyncTutor} calmVariant={calmVariant} />;
  }
  if (variant === 'blindfold-direction') {
    return <BlindfoldDirectionDemo block={block} onSyncTutor={onSyncTutor} calmVariant={calmVariant} />;
  }
  return (
    <div className="flex flex-col gap-5">
      <ClassroomLoopDemo block={block} onSyncTutor={onSyncTutor} calmVariant={calmVariant} />
      <BlindfoldDirectionDemo block={block} onSyncTutor={onSyncTutor} calmVariant={calmVariant} />
    </div>
  );
}
