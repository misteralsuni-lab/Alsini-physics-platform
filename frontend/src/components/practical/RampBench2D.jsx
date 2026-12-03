import React, { useMemo } from 'react';
import {
  RAMP_LENGTH_M,
  DEFAULT_CARD_LENGTH_M,
  computeRampAngleDeg,
  roundTo,
} from '../../lib/rampLabPhysics';

const SVG_W = 880;
const SVG_H = 390;
const BENCH_Y = 336;
const PIVOT_X = 776;
const PX_PER_M = 480; // 1.20 m ramp = 576 px

/**
 * Variant A: Instant-load 2D SVG Lab Bench for Spec 1.5 Ramp Investigation.
 * Renders stackable support blocks, vertical metre ruler with set-square badge,
 * slope metre ruler with eye-level sightline cue, toy car with front fiducial
 * marker and optional 0.10 m card strip, and stopwatch or dual light-gate readout.
 */
export default function RampBench2D({
  rampHeightM = 0.2,
  rampLengthM = RAMP_LENGTH_M,
  trackDistanceM = 0.8,
  timingMode = 'stopwatch',
  cardLengthM = DEFAULT_CARD_LENGTH_M,
  currentMotion,
  idealRun,
  reducedMotion = false,
}) {
  const angleDeg = useMemo(
    () => computeRampAngleDeg(rampHeightM, rampLengthM),
    [rampHeightM, rampLengthM]
  );
  const angleRad = (angleDeg * Math.PI) / 180;
  const rampPx = rampLengthM * PX_PER_M;

  const topX = PIVOT_X - rampPx * Math.cos(angleRad);
  const topY = BENCH_Y - rampPx * Math.sin(angleRad);

  // Stackable wooden support blocks aligned under the raised end of the ramp
  const blockCount = Math.max(1, Math.round(rampHeightM / 0.05));
  const supportOffsetPx = 30;
  const supportX = topX + supportOffsetPx * Math.cos(angleRad);
  const supportTopY = topY + supportOffsetPx * Math.sin(angleRad) + 12;
  const supportSpanY = Math.max(16, BENCH_Y - supportTopY);
  const singleBlockH = supportSpanY / blockCount;

  const startMarkM = 0.04;
  const finishMarkM = Math.min(rampLengthM - 0.04, startMarkM + trackDistanceM);
  const startX = startMarkM * PX_PER_M;
  const finishX = finishMarkM * PX_PER_M;

  const travelM = currentMotion?.s ?? 0;
  const carFrontX = Math.min(rampPx - 14, (startMarkM + travelM) * PX_PER_M);
  const carLenPx = 68;
  const carRearX = carFrontX - carLenPx;
  const wheelR = 9;
  const wheelDeg = ((travelM / 0.018) * 180) / Math.PI;
  const cardLenPx = cardLengthM * PX_PER_M;

  const isLightGates = timingMode === 'light_gates';
  const gate1Broken =
    isLightGates && carFrontX >= startX && carFrontX - cardLenPx <= startX;
  const gate2Broken =
    isLightGates && carFrontX >= finishX && carFrontX - cardLenPx <= finishX;

  const rulerTicks = useMemo(() => {
    const out = [];
    for (let cm = 0; cm <= 120; cm += 5) {
      out.push({
        cm,
        x: (cm / 100) * PX_PER_M,
        isMajor: cm % 20 === 0,
      });
    }
    return out;
  }, []);

  const verticalRulerX = Math.max(54, topX - 42);

  return (
    <div className="relative w-full bg-[#050505] border border-[#1F1F1F] rounded-lg overflow-hidden">
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label={`2D SVG lab bench showing toy car on ${rampLengthM.toFixed(2)} m ramp raised to ${rampHeightM.toFixed(2)} m over track distance ${trackDistanceM.toFixed(2)} m`}
        className="w-full h-auto block select-none"
      >
        <defs>
          <pattern id="spec15-bench-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path
              d="M 32 0 L 0 0 0 32"
              fill="none"
              stroke="rgba(255,255,255,0.035)"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="#050505" />
        <rect x="0" y="0" width={SVG_W} height={BENCH_Y} fill="url(#spec15-bench-grid)" />

        {/* Vertical Metre Ruler + Set-Square Perpendicular Badge */}
        <g aria-label="Vertical metre ruler with set square">
          <rect
            x={verticalRulerX - 8}
            y={topY - 6}
            width={16}
            height={BENCH_Y - topY + 6}
            rx="1.5"
            fill="#0D0F13"
            stroke="#343A46"
            strokeWidth="1"
          />
          {Array.from({ length: 7 }).map((_, idx) => {
            const y = BENCH_Y - idx * ((BENCH_Y - topY) / 6);
            return (
              <line
                key={idx}
                x1={verticalRulerX - 8}
                y1={y}
                x2={verticalRulerX + (idx % 2 === 0 ? 4 : 0)}
                y2={y}
                stroke={idx % 2 === 0 ? '#D1D5DB' : '#6B7280'}
                strokeWidth="1"
              />
            );
          })}
          {/* Set-square right-angle triangle at bench base */}
          <polygon
            points={`${verticalRulerX + 8},${BENCH_Y} ${verticalRulerX + 34},${BENCH_Y} ${verticalRulerX + 8},${BENCH_Y - 26}`}
            fill="#00D4AA"
            fillOpacity="0.14"
            stroke="#00D4AA"
            strokeWidth="1.2"
          />
          <rect
            x={verticalRulerX + 8}
            y={BENCH_Y - 8}
            width={8}
            height={8}
            fill="none"
            stroke="#00D4AA"
            strokeWidth="1"
          />
          <rect
            x={Math.max(10, verticalRulerX - 44)}
            y={Math.max(14, topY - 32)}
            width={106}
            height={22}
            rx="4"
            fill="#0D0D0D"
            stroke="#00D4AA"
            strokeOpacity="0.45"
          />
          <text
            x={Math.max(63, verticalRulerX + 9)}
            y={Math.max(28, topY - 17)}
            textAnchor="middle"
            fill="#00D4AA"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            h = {rampHeightM.toFixed(2)} m (90°)
          </text>
        </g>

        {/* Stackable Wooden Support Blocks */}
        <g aria-label="Stacked support blocks">
          {Array.from({ length: blockCount }).map((_, idx) => {
            const by = BENCH_Y - (idx + 1) * singleBlockH;
            return (
              <rect
                key={idx}
                x={supportX - 24}
                y={by + 1}
                width={48}
                height={Math.max(4, singleBlockH - 2)}
                rx="2"
                fill="#4D3622"
                stroke="#855F3D"
                strokeWidth="1.1"
              />
            );
          })}
        </g>

        {/* Lab Bench Surface */}
        <rect x="0" y={BENCH_Y} width={SVG_W} height={SVG_H - BENCH_Y} fill="#0D0F13" />
        <line x1="0" y1={BENCH_Y} x2={SVG_W} y2={BENCH_Y} stroke="#2B303A" strokeWidth="2.5" />
        <text
          x="20"
          y={BENCH_Y + 26}
          fill="#9CA3AF"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          letterSpacing="0.06em"
        >
          VARIANT A: 2D SVG LAB BENCH · SET SQUARE 90° TO BENCH
        </text>
        <text
          x={SVG_W - 20}
          y={BENCH_Y + 26}
          textAnchor="end"
          fill="#9CA3AF"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          SLOPE {angleDeg.toFixed(1)}° · RUNWAY {rampLengthM.toFixed(2)} m
        </text>

        {/* Rotated Ramp Runway Frame */}
        <g transform={`translate(${topX}, ${topY}) rotate(${angleDeg})`}>
          {/* Runway plank */}
          <rect
            x={0}
            y={0}
            width={rampPx}
            height={13}
            rx="2"
            fill="#1A2029"
            stroke="#00D4AA"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
          <rect x={1} y={0} width={rampPx - 2} height={4} fill="#25313E" />

          {/* Top release stop & bottom end cushion */}
          <rect x={-4} y={-16} width={6} height={29} rx="1.5" fill="#2A2F3A" stroke="#6B7280" />
          <rect
            x={rampPx - 8}
            y={-18}
            width={9}
            height={31}
            rx="2"
            fill="#2B1818"
            stroke="#FF6B35"
            strokeWidth="1.2"
          />

          {/* Slope Metre Ruler */}
          <g transform="translate(0, 17)">
            <rect
              x={0}
              y={0}
              width={rampPx}
              height={19}
              rx="1.5"
              fill="#0B0C0E"
              stroke="#2C3038"
              strokeWidth="1"
            />
            {rulerTicks.map((tk) => (
              <g key={tk.cm}>
                <line
                  x1={tk.x}
                  y1={0}
                  x2={tk.x}
                  y2={tk.isMajor ? 9 : 5}
                  stroke={tk.isMajor ? '#E5E7EB' : '#6B7280'}
                  strokeWidth={tk.isMajor ? 1.1 : 0.75}
                />
                {tk.isMajor && (
                  <text
                    x={tk.x + 2}
                    y={16.5}
                    fill="#9CA3AF"
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {(tk.cm / 100).toFixed(1)}m
                  </text>
                )}
              </g>
            ))}
          </g>

          {/* Distance s span indicator */}
          <g transform="translate(0, 42)">
            <line x1={startX} y1={4} x2={finishX} y2={4} stroke="#00D4AA" strokeWidth="1.6" />
            <line x1={startX} y1={-3} x2={startX} y2={10} stroke="#00D4AA" strokeWidth="1.5" />
            <line x1={finishX} y1={-3} x2={finishX} y2={10} stroke="#FF6B35" strokeWidth="1.5" />
            <rect
              x={(startX + finishX) / 2 - 42}
              y={-5}
              width={84}
              height={18}
              rx="3"
              fill="#050505"
              stroke="#00D4AA"
              strokeOpacity="0.5"
            />
            <text
              x={(startX + finishX) / 2}
              y={7.5}
              textAnchor="middle"
              fill="#F5F5F5"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              s = {trackDistanceM.toFixed(2)} m
            </text>
          </g>

          {/* Start Fiducial Mark & Finish Mark */}
          <line
            x1={startX}
            y1={-52}
            x2={startX}
            y2={17}
            stroke="#00D4AA"
            strokeWidth="1.4"
            strokeDasharray={isLightGates ? 'none' : '4 3'}
          />
          <rect x={startX - 28} y={-68} width={56} height={16} rx="3" fill="#0D0D0D" stroke="#00D4AA" />
          <text
            x={startX}
            y={-57}
            textAnchor="middle"
            fill="#00D4AA"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            {isLightGates ? 'GATE 1' : 'FIDUCIAL'}
          </text>

          <line
            x1={finishX}
            y1={-52}
            x2={finishX}
            y2={17}
            stroke="#FF6B35"
            strokeWidth="1.4"
            strokeDasharray={isLightGates ? 'none' : '4 3'}
          />
          <rect x={finishX - 28} y={-68} width={56} height={16} rx="3" fill="#0D0D0D" stroke="#FF6B35" />
          <text
            x={finishX}
            y={-57}
            textAnchor="middle"
            fill="#FF6B35"
            fontSize="9"
            fontFamily="JetBrains Mono, monospace"
          >
            {isLightGates ? 'GATE 2' : 'FINISH'}
          </text>

          {/* Eye-level Sightline Cue at Finish Mark */}
          <g transform={`translate(${finishX}, -92)`}>
            <line x1={0} y1={10} x2={0} y2={24} stroke="#A79BFF" strokeWidth="1.2" strokeDasharray="3 2" />
            <ellipse cx="0" cy="4" rx="9" ry="4.5" fill="#0D0D0D" stroke="#A79BFF" strokeWidth="1.2" />
            <circle cx="0" cy="4" r="2" fill="#A79BFF" />
            <text
              x="13"
              y="7"
              fill="#C4B5FD"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              Read at eye level
            </text>
          </g>

          {/* Dual Light Gate Optical Housings */}
          {isLightGates && (
            <g>
              {[
                { x: startX, broken: gate1Broken, color: '#00D4AA' },
                { x: finishX, broken: gate2Broken, color: '#FF6B35' },
              ].map((g, idx) => (
                <g key={idx} transform={`translate(${g.x}, 0)`}>
                  <line
                    x1={0}
                    y1={-50}
                    x2={0}
                    y2={-2}
                    stroke={g.broken ? '#FBBF24' : '#00D4AA'}
                    strokeWidth={g.broken ? 3 : 1.7}
                  />
                  <rect
                    x={-8}
                    y={-54}
                    width={16}
                    height={8}
                    rx="2"
                    fill="#141414"
                    stroke={g.broken ? '#FBBF24' : g.color}
                    strokeWidth="1.4"
                  />
                  <circle
                    cx={0}
                    cy={-50}
                    r="2.2"
                    fill={g.broken ? '#FBBF24' : '#00D4AA'}
                  />
                </g>
              ))}
            </g>
          )}

          {/* Toy Car aligned cleanly by front edge */}
          <g>
            {isLightGates && (
              <rect
                x={carFrontX - cardLenPx}
                y={-50}
                width={cardLenPx}
                height={20}
                rx="1.5"
                fill="#F5F5F5"
                stroke="#00D4AA"
                strokeWidth="1.5"
              />
            )}
            <path
              d={[
                `M ${carRearX + 2} ${-wheelR}`,
                `L ${carFrontX - 2} ${-wheelR}`,
                `L ${carFrontX} ${-wheelR - 9}`,
                `L ${carRearX + carLenPx * 0.68} ${-wheelR - 20}`,
                `L ${carRearX + carLenPx * 0.24} ${-wheelR - 20}`,
                `L ${carRearX + 2} ${-wheelR - 9}`,
                'Z',
              ].join(' ')}
              fill="#112826"
              stroke="#00D4AA"
              strokeWidth="1.7"
            />
            <path
              d={`M ${carRearX + carLenPx * 0.28} ${-wheelR - 17} L ${carRearX + carLenPx * 0.64} ${-wheelR - 17} L ${carRearX + carLenPx * 0.74} ${-wheelR - 9} L ${carRearX + carLenPx * 0.18} ${-wheelR - 9} Z`}
              fill="#00D4AA"
              fillOpacity="0.22"
            />
            {/* Front alignment dot */}
            <circle cx={carFrontX} cy={-wheelR - 4} r="3" fill="#00D4AA" />
            {[carRearX + 16, carFrontX - 15].map((wx, idx) => (
              <g key={idx} transform={`translate(${wx}, ${-wheelR}) rotate(${wheelDeg})`}>
                <circle r={wheelR} fill="#09090B" stroke="#E5E7EB" strokeWidth="1.6" />
                <line x1={-wheelR + 2} y1={0} x2={wheelR - 2} y2={0} stroke="#00D4AA" strokeWidth="1.3" />
                <circle r="1.8" fill="#F5F5F5" />
              </g>
            ))}
          </g>
        </g>

        {/* Live Instrument Readout Box (Stopwatch vs Data Logger) */}
        <g transform={`translate(${SVG_W - 244}, 14)`}>
          <rect
            x="0"
            y="0"
            width="230"
            height={isLightGates ? 82 : 68}
            rx="6"
            fill="#0D0D0D"
            fillOpacity="0.94"
            stroke={isLightGates ? '#00D4AA' : '#1F1F1F'}
            strokeOpacity={isLightGates ? 0.45 : 1}
          />
          <text
            x="12"
            y="18"
            fill="#9CA3AF"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="0.06em"
          >
            {isLightGates ? 'LIGHT GATE DATA LOGGER' : 'HANDHELD STOPWATCH'}
          </text>
          <text
            x="12"
            y="38"
            fill="#00D4AA"
            fontSize="14"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
          >
            t = {(currentMotion?.t ?? 0).toFixed(isLightGates ? 3 : 2)} s
          </text>
          <text
            x="126"
            y="38"
            fill="#F5F5F5"
            fontSize="13"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
          >
            v = {(currentMotion?.v ?? 0).toFixed(2)} m/s
          </text>
          <text
            x="12"
            y="56"
            fill="#9CA3AF"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            s = {(currentMotion?.s ?? 0).toFixed(2)} m · card {cardLengthM.toFixed(2)} m
          </text>
          {isLightGates && (
            <text
              x="12"
              y="72"
              fill="#FF6B35"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              Gate pass: {idealRun ? roundTo(idealRun.gatePassageTimeS, 3).toFixed(3) : '0.000'} s
            </text>
          )}
        </g>

        {reducedMotion && (
          <g transform="translate(14, 14)">
            <rect x="0" y="0" width="214" height="22" rx="4" fill="#0D0D0D" stroke="#1F1F1F" />
            <text
              x="10"
              y="14"
              fill="#9CA3AF"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
            >
              Reduced motion: instant readout
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
