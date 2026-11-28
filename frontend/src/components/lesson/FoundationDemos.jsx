import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Compass, Sparkles, ArrowRight } from 'lucide-react';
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

export default function FoundationDemos({ block, onSyncTutor }) {
  // Demo 1: Distance vs Displacement classroom loop (0..24 m)
  const [loopDist, setLoopDist] = useState(12);
  const [isWalking, setIsWalking] = useState(false);
  const rafRef = useRef(null);
  const lastTsRef = useRef(null);

  // Demo 2: Blindfold Scalar vs Vector + Speed vs Velocity
  const [instructionMode, setInstructionMode] = useState('scalar'); // 'scalar' | 'vector'
  const [travelDirection, setTravelDirection] = useState('east'); // 'east' | 'west'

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
  const displacementM = Math.hypot(pos.x, pos.y);
  const isBackAtStart = loopDist >= 23.95;

  // Map 8m x 4m room into SVG 320 x 170
  const mapX = (mx) => 48 + (mx / 8) * 224;
  const mapY = (my) => 34 + (my / 4) * 102;

  // Build walked polyline vertices up to current loopDist
  const walkedPoints = ['48,34'];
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

  const syncFoundationToTutor = (topic, promptHint) => {
    if (!onSyncTutor) return;
    const telemetry = buildSafeInteractiveState({
      blockId: block?.id || null,
      blockSlug: block?.slug || 'distance-time-and-speed',
      specRefs: block?.spec_refs || ['1.3', '1.4'],
      mode: 'lesson',
      formulaRef: 'ch1.average_speed',
    });
    onSyncTutor(telemetry, {
      label: topic,
      teacherLabel: `${topic} · Spec 1.3–1.4`,
      detail: promptHint,
      formulaRef: 'ch1.average_speed',
      specRef: '1.3–1.4',
      suggestedPrompt: promptHint,
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Demo 1: Classroom Loop — Distance vs. Displacement */}
      <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0A0A0A] flex items-center justify-between gap-2">
          <div>
            <p className="font-studio-mono text-[10px] uppercase tracking-[0.08em] text-[#00D4AA]">
              Interactive Visual Demo 1
            </p>
            <h4 className="font-studio-display text-[14px] font-medium text-[#F5F5F5]">
              Distance vs. Displacement (Classroom Loop)
            </h4>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (loopDist >= 23.95) setLoopDist(0);
                setIsWalking((prev) => !prev);
              }}
              aria-label={isWalking ? 'Pause classroom walk' : 'Play classroom walk'}
              className="h-7 px-2.5 rounded-md bg-[#141414] border border-white/[0.1] hover:border-[#00D4AA]/40 text-[#F5F5F5] text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
            >
              {isWalking ? (
                <>
                  <Pause className="w-3 h-3 text-[#00D4AA]" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 text-[#00D4AA]" />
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
              className="w-7 h-7 rounded-md bg-[#141414] border border-white/[0.08] hover:border-white/[0.18] text-[#9CA3AF] hover:text-[#F5F5F5] flex items-center justify-center transition-colors duration-150"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
          <svg
            viewBox="0 0 320 170"
            role="img"
            aria-label={`Classroom loop animation showing distance ${loopDist.toFixed(1)} metres and displacement ${displacementM.toFixed(1)} metres`}
            className="w-full h-auto bg-[#050505] border border-white/[0.06] rounded-md"
          >
            {/* Room outline */}
            <rect
              x={mapX(0)}
              y={mapY(0)}
              width={224}
              height={102}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="4 4"
              strokeWidth="1.2"
            />
            {/* Wall length labels */}
            <text x={160} y={24} textAnchor="middle" fill="#6B7280" fontSize="10" fontFamily="JetBrains Mono, monospace">
              8 m
            </text>
            <text x={286} y={88} textAnchor="start" fill="#6B7280" fontSize="10" fontFamily="JetBrains Mono, monospace">
              4 m
            </text>

            {/* Walked path (Distance) */}
            <polyline
              points={walkedPoints.join(' ')}
              fill="none"
              stroke="#00D4AA"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Straight-line displacement vector */}
            {displacementM > 0.15 && (
              <line
                x1={mapX(0)}
                y1={mapY(0)}
                x2={mapX(pos.x)}
                y2={mapY(pos.y)}
                stroke="#FF6B35"
                strokeWidth="2"
                strokeDasharray="5 3"
              />
            )}

            {/* Start mark */}
            <circle cx={mapX(0)} cy={mapY(0)} r="5" fill="#050505" stroke="#F5F5F5" strokeWidth="1.5" />
            <text x={mapX(0) - 6} y={mapY(0) - 10} fill="#9CA3AF" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              START
            </text>

            {/* Student walker dot */}
            <circle cx={mapX(pos.x)} cy={mapY(pos.y)} r="6" fill="#00D4AA" />
            <circle cx={mapX(pos.x)} cy={mapY(pos.y)} r="10" fill="#00D4AA" fillOpacity="0.18" />

            {/* Legend */}
            <line x1={18} y1={154} x2={34} y2={154} stroke="#00D4AA" strokeWidth="2.5" />
            <text x={40} y={157} fill="#9CA3AF" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
              Path (Distance)
            </text>
            <line x1={150} y1={154} x2={166} y2={154} stroke="#FF6B35" strokeWidth="2" strokeDasharray="4 2" />
            <text x={172} y={157} fill="#9CA3AF" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
              Start → Now (Displacement)
            </text>
          </svg>

          {/* Scrub slider + preset positions */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <label htmlFor="classroom-loop-slider" className="font-studio-mono text-[11px] text-[#9CA3AF] shrink-0">
                Walk
              </label>
              <input
                id="classroom-loop-slider"
                type="range"
                min={0}
                max={24}
                step={0.2}
                value={loopDist}
                onChange={(e) => {
                  setIsWalking(false);
                  setLoopDist(Number(e.target.value));
                }}
                className="flex-1 accent-[#00D4AA] cursor-pointer"
              />
              <div className="flex items-center gap-1 shrink-0">
                {[
                  { label: '0 m', val: 0 },
                  { label: '12 m', val: 12 },
                  { label: '24 m', val: 24 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setIsWalking(false);
                      setLoopDist(preset.val);
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#141414] border border-white/[0.08] hover:border-[#00D4AA]/40 font-studio-mono text-[10px] text-[#9CA3AF] hover:text-[#F5F5F5] transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="px-3 py-2 rounded-md bg-[#050505] border border-[#00D4AA]/25">
                <div className="font-studio-mono text-[10px] uppercase text-[#6B7280]">
                  Distance (Scalar)
                </div>
                <div className="font-studio-mono tabular-nums text-[15px] font-medium text-[#00D4AA]">
                  {loopDist.toFixed(1)} m
                </div>
              </div>
              <div className="px-3 py-2 rounded-md bg-[#050505] border border-[#FF6B35]/25">
                <div className="font-studio-mono text-[10px] uppercase text-[#6B7280]">
                  Displacement (Vector)
                </div>
                <div className="font-studio-mono tabular-nums text-[15px] font-medium text-[#FF6B35]">
                  {isBackAtStart ? '0.0 m' : `${displacementM.toFixed(1)} m`}
                </div>
              </div>
            </div>

            <p className="text-[12.5px] text-[#9CA3AF] leading-relaxed">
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
          </div>
        </div>
      </div>

      {/* Demo 2: Blindfold Direction (Scalar vs. Vector) + Speed vs. Velocity */}
      <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0A0A0A] flex items-center justify-between gap-2">
          <div>
            <p className="font-studio-mono text-[10px] uppercase tracking-[0.08em] text-[#6C5CE7]">
              Interactive Visual Demo 2
            </p>
            <h4 className="font-studio-display text-[14px] font-medium text-[#F5F5F5]">
              Scalar vs. Vector &amp; Speed vs. Velocity
            </h4>
          </div>
          <button
            type="button"
            onClick={() =>
              syncFoundationToTutor(
                'Scalar vs. Vector Foundation',
                'How does direction separate a scalar like speed from a vector like velocity?'
              )
            }
            className="h-7 px-2 rounded-md bg-[#141414] border border-white/[0.08] hover:border-[#00D4AA]/40 text-[11.5px] text-[#9CA3AF] hover:text-[#00D4AA] flex items-center gap-1 transition-colors duration-150"
          >
            <Sparkles className="w-3 h-3" />
            <span>Ask Tutor</span>
          </button>
        </div>

        <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
          {/* Instruction toggle */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#050505] p-1 rounded-md border border-white/[0.06]">
            <button
              type="button"
              onClick={() => setInstructionMode('scalar')}
              aria-pressed={instructionMode === 'scalar'}
              className={[
                'py-1.5 px-2.5 rounded text-xs font-medium transition-colors duration-150',
                instructionMode === 'scalar'
                  ? 'bg-[#141414] text-[#F5F5F5] border border-white/[0.12]'
                  : 'text-[#8A8F98] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              “Walk 5 m” (Scalar)
            </button>
            <button
              type="button"
              onClick={() => setInstructionMode('vector')}
              aria-pressed={instructionMode === 'vector'}
              className={[
                'py-1.5 px-2.5 rounded text-xs font-medium transition-colors duration-150',
                instructionMode === 'vector'
                  ? 'bg-[#141414] text-[#00D4AA] border border-[#00D4AA]/35'
                  : 'text-[#8A8F98] hover:text-[#F5F5F5]',
              ].join(' ')}
            >
              “Walk 5 m East” (Vector)
            </button>
          </div>

          {/* Blindfold Compass SVG */}
          <svg
            viewBox="0 0 320 140"
            role="img"
            aria-label={
              instructionMode === 'scalar'
                ? 'Scalar instruction Walk 5 m leaves direction ambiguous in a full circle'
                : 'Vector instruction Walk 5 m East gives both magnitude and direction'
            }
            className="w-full h-auto bg-[#050505] border border-white/[0.06] rounded-md"
          >
            {/* Subtle compass crosshairs */}
            <line x1="160" y1="16" x2="160" y2="124" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <line x1="40" y1="70" x2="280" y2="70" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <text x="160" y="14" textAnchor="middle" fill="#6B7280" fontSize="9.5" fontFamily="JetBrains Mono, monospace">N</text>
            <text x="160" y="135" textAnchor="middle" fill="#6B7280" fontSize="9.5" fontFamily="JetBrains Mono, monospace">S</text>
            <text x="288" y="73" textAnchor="start" fill="#6B7280" fontSize="9.5" fontFamily="JetBrains Mono, monospace">E</text>
            <text x="32" y="73" textAnchor="end" fill="#6B7280" fontSize="9.5" fontFamily="JetBrains Mono, monospace">W</text>

            {instructionMode === 'scalar' ? (
              <>
                <circle
                  cx="160"
                  cy="70"
                  r="46"
                  fill="#6C5CE7"
                  fillOpacity="0.08"
                  stroke="#6C5CE7"
                  strokeDasharray="4 4"
                  strokeWidth="1.5"
                />
                {[0, 60, 120, 180, 240, 300].map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const x2 = 160 + Math.cos(rad) * 44;
                  const y2 = 70 + Math.sin(rad) * 44;
                  return (
                    <line
                      key={deg}
                      x1="160"
                      y1="70"
                      x2={x2}
                      y2={y2}
                      stroke="#6C5CE7"
                      strokeOpacity="0.45"
                      strokeWidth="1.2"
                    />
                  );
                })}
                <text x="160" y="110" textAnchor="middle" fill="#9CA3AF" fontSize="9.5" fontFamily="IBM Plex Sans, sans-serif">
                  Any direction? Magnitude only (5 m)
                </text>
              </>
            ) : (
              <>
                <line x1="160" y1="70" x2="246" y2="70" stroke="#00D4AA" strokeWidth="3" strokeLinecap="round" />
                <polygon points="254,70 242,63 242,77" fill="#00D4AA" />
                <text x="206" y="58" textAnchor="middle" fill="#00D4AA" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  5 m East
                </text>
              </>
            )}

            <circle cx="160" cy="70" r="5" fill="#F5F5F5" />
          </svg>

          {/* Speed vs Velocity mini-strip */}
          <div className="p-3 rounded-md bg-[#050505] border border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#F5F5F5]">
                <Compass className="w-3.5 h-3.5 text-[#00D4AA]" strokeWidth={1.5} />
                <span>Speed vs. Velocity</span>
              </div>
              <button
                type="button"
                onClick={() => setTravelDirection((d) => (d === 'east' ? 'west' : 'east'))}
                className="px-2 py-0.5 rounded bg-[#141414] border border-white/[0.1] hover:border-[#00D4AA]/40 text-[11px] font-studio-mono text-[#F5F5F5] flex items-center gap-1 transition-colors"
              >
                <span>Flip Direction</span>
                <ArrowRight
                  className={`w-3 h-3 text-[#00D4AA] transition-transform duration-150 ${
                    travelDirection === 'west' ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[12px] font-studio-mono tabular-nums">
              <div className="px-2.5 py-1.5 rounded bg-[#0D0D0D] border border-white/[0.06]">
                <span className="text-[#6B7280] block text-[10px]">SPEED (SCALAR)</span>
                <span className="text-[#F5F5F5]">5.0 m/s</span>
              </div>
              <div className="px-2.5 py-1.5 rounded bg-[#0D0D0D] border border-[#00D4AA]/25">
                <span className="text-[#6B7280] block text-[10px]">VELOCITY (VECTOR)</span>
                <span className="text-[#00D4AA]">
                  {travelDirection === 'east' ? '+5.0 m/s East' : '−5.0 m/s West'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
