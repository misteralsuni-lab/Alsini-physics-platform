import React, { useMemo } from 'react';
import {
  RAMP_LENGTH_M,
  START_MARK_M,
  DEFAULT_CARD_LENGTH_M,
  computeRampAngleDeg,
  computeGateInterruptState,
  roundTo,
} from '../../lib/rampLabPhysics';

const SVG_W = 880;
const SVG_H = 380;
const BENCH_Y = 334;
const PIVOT_X = 760;
const PX_PER_M = 450; // 1.20 m ramp = 540 px
const PLANK_H = 18; // Top runway deck + integrated front-edge calibrated slope ruler
const DECK_Y = -PLANK_H; // Car wheels and light-gate bases rest cleanly on top of deck

/**
 * Variant A: Instant-load 2D SVG Lab Bench for Spec 1.5 Ramp Investigation.
 * - Ramp bottom edge pivots cleanly on BENCH_Y so runway and slope ruler never clip or sink into bench.
 * - Dual light gates render as open U-frames using explicit SVG paint order:
 *   back post -> car + 0.10 m card strip -> optical beam -> translucent front sensor cap.
 * - Beam glows #00D4AA when clear and shifts strictly to #FF6B35 while interrupted by the card.
 * - Full AO3 cues: vertical metre ruler with 90 degree set-square, calibrated slope metre ruler,
 *   distance s bracket, START/FINISH or GATE 1/GATE 2 markers, and eye-level sightline cue.
 */
export default function RampBench2D({
  rampHeightM = 0.2,
  rampLengthM = RAMP_LENGTH_M,
  trackDistanceM = 0.8,
  timingMode = 'stopwatch',
  cardLengthM = DEFAULT_CARD_LENGTH_M,
  currentMotion,
  idealRun,
  setupAudit = null,
}) {
  const angleDeg = useMemo(
    () => computeRampAngleDeg(rampHeightM, rampLengthM),
    [rampHeightM, rampLengthM]
  );
  const angleRad = (angleDeg * Math.PI) / 180;
  const rampPx = rampLengthM * PX_PER_M;

  // Pivot bottom-right corner of ramp plank right on BENCH_Y
  const topX = PIVOT_X - rampPx * Math.cos(angleRad);
  const topY = BENCH_Y - rampPx * Math.sin(angleRad);

  // Stackable wooden support blocks aligned flush beneath the raised end of the ramp
  const blockCount = Math.max(1, Math.round(rampHeightM / 0.05));
  const supportOffsetPx = 30;
  const supportX = topX + supportOffsetPx * Math.cos(angleRad);
  const supportTopY = topY + supportOffsetPx * Math.sin(angleRad);
  const supportSpanY = Math.max(14, BENCH_Y - supportTopY);
  const singleBlockH = supportSpanY / blockCount;

  const startMarkM = START_MARK_M;
  const finishMarkM = Math.min(rampLengthM - 0.04, startMarkM + trackDistanceM);
  const startX = startMarkM * PX_PER_M;
  const finishX = finishMarkM * PX_PER_M;

  // BUG-02: physicalTravelM continues coasting cleanly through FINISH / GATE 2 to the end bumper
  const travelM = currentMotion?.physicalTravelM ?? currentMotion?.s ?? 0;
  const carFrontM = Math.min(rampLengthM - 0.03, startMarkM + travelM);
  const carFrontX = carFrontM * PX_PER_M;
  const carLenPx = 64;
  const carRearX = carFrontX - carLenPx;
  const wheelR = 8.5;
  const wheelDeg = ((travelM / 0.018) * 180) / Math.PI;
  const cardLenPx = cardLengthM * PX_PER_M;

  const isAuditMode = Boolean(setupAudit);
  const isRulerFixed = !isAuditMode || Boolean(setupAudit.rulerFixed);
  const isEyeFixed = !isAuditMode || Boolean(setupAudit.eyeFixed);
  const rulerTiltDeg = isRulerFixed ? 0 : -14;
  const rulerAccent = isRulerFixed ? '#00D4AA' : '#FF6B35';
  const eyeAccent = isEyeFixed ? '#A79BFF' : '#FF6B35';

  const isLightGates = timingMode === 'light_gates';
  const gateState = computeGateInterruptState({
    carFrontM,
    startMarkM,
    finishMarkM,
    cardLengthM,
  });
  const gate1Broken = isLightGates && gateState.gate1Interrupted;
  const gate2Broken = isLightGates && gateState.gate2Interrupted;

  const lightGates = [
    { id: 'gate1', x: startX, broken: gate1Broken },
    { id: 'gate2', x: finishX, broken: gate2Broken },
  ];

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

  // Vertical ruler sits cleanly left of the raised end, with Height h badge to its left
  const verticalRulerX = Math.max(152, topX - 46);
  const rulerTopY = topY - PLANK_H * Math.cos(angleRad);
  const hBadgeY = Math.max(
    18,
    Math.min(BENCH_Y - 34, (rulerTopY + BENCH_Y) / 2 - 11)
  );

  // Anchor eye-level parallax cue strictly to the vertical metre ruler measuring height h
  const rulerEyeY = isEyeFixed ? rulerTopY : Math.max(24, rulerTopY - 34);

  // Card sits vertically on car roof; open U-frame leaves clear daylight above card
  const cardTopY = DECK_Y - 46;
  const cardHeight = 19;
  const beamY = cardTopY + cardHeight / 2; // exact vertical center of 0.10 m interrupt card
  const archCeilingY = DECK_Y - 56;
  const archTopY = DECK_Y - 65;

  return (
    <div className="relative w-full h-full min-h-[210px] bg-[#050505] border border-[#1F1F1F] rounded-lg overflow-hidden flex items-center justify-center">
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`2D SVG lab bench showing toy car on ${rampLengthM.toFixed(2)} m ramp raised to ${rampHeightM.toFixed(2)} m over track distance ${trackDistanceM.toFixed(2)} m`}
        className="w-full h-full block select-none"
        style={{ width: '100%', height: '100%' }}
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

        {/* Vertical Metre Ruler + 90 degree Set-Square Perpendicular Badge */}
        <g
          role={!isRulerFixed ? 'button' : undefined}
          tabIndex={!isRulerFixed ? 0 : undefined}
          aria-label={
            !isRulerFixed
              ? 'Setup flaw: vertical metre ruler is tilted without a 90 degree set square. Activate to snap vertical and add set square.'
              : 'Vertical metre ruler with set square'
          }
          onClick={!isRulerFixed ? () => setupAudit?.onFixRuler?.() : undefined}
          onKeyDown={
            !isRulerFixed
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setupAudit?.onFixRuler?.();
                  }
                }
              : undefined
          }
          className={!isRulerFixed ? 'cursor-pointer focus:outline-none' : undefined}
        >
          {!isRulerFixed && (
            <rect
              x={Math.max(8, verticalRulerX - 142)}
              y={Math.max(8, rulerTopY - 14)}
              width={194}
              height={BENCH_Y - Math.max(8, rulerTopY - 14) + 6}
              rx="8"
              fill="rgba(255,107,53,0.12)"
              stroke="#FF6B35"
              strokeWidth="2"
              strokeDasharray="5 3"
            />
          )}

          {/* Horizontal alignment cue from vertical ruler to raised ramp top */}
          {isRulerFixed && (
            <line
              x1={verticalRulerX + 8}
              y1={rulerTopY}
              x2={topX}
              y2={rulerTopY}
              stroke="#00D4AA"
              strokeOpacity="0.45"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          <g transform={`rotate(${rulerTiltDeg} ${verticalRulerX} ${BENCH_Y})`}>
            <rect
              x={verticalRulerX - 8}
              y={rulerTopY - 4}
              width={16}
              height={BENCH_Y - rulerTopY + 4}
              rx="1.5"
              fill="#0D0F13"
              stroke={isRulerFixed ? '#343A46' : '#FF6B35'}
              strokeWidth={isRulerFixed ? 1 : 1.5}
            />
            {Array.from({ length: 7 }).map((_, idx) => {
              const y = BENCH_Y - idx * ((BENCH_Y - rulerTopY) / 6);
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
          </g>

          {/* Set-square right-angle triangle resting on bench */}
          {isRulerFixed && (
            <>
              <polygon
                points={`${verticalRulerX + 8},${BENCH_Y} ${verticalRulerX + 34},${BENCH_Y} ${verticalRulerX + 8},${BENCH_Y - 26}`}
                fill="#00D4AA"
                fillOpacity="0.18"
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
            </>
          )}

          {/* Height label positioned cleanly left of the vertical ruler */}
          <line
            x1={verticalRulerX - 18}
            y1={hBadgeY + 11}
            x2={verticalRulerX - 8}
            y2={hBadgeY + 11}
            stroke={rulerAccent}
            strokeOpacity="0.6"
            strokeWidth="1"
          />
          <rect
            x={Math.max(14, verticalRulerX - 138)}
            y={hBadgeY}
            width={120}
            height={22}
            rx="4"
            fill="#0D0D0D"
            stroke={rulerAccent}
            strokeOpacity={isRulerFixed ? 0.55 : 0.95}
          />
          <text
            x={Math.max(74, verticalRulerX - 78)}
            y={hBadgeY + 14.5}
            textAnchor="middle"
            fill={rulerAccent}
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {isRulerFixed
              ? `Height h = ${rampHeightM.toFixed(2)} m`
              : `h = ${(rampHeightM + 0.02).toFixed(2)} m (tilted)`}
          </text>
        </g>

        {/* Eye-Level Parallax Sightline anchored strictly to the Vertical Metre Ruler (Step 4 Spot the Error) */}
        {isAuditMode && (
          <g
            transform={`translate(${Math.max(26, verticalRulerX - 74)}, ${rulerEyeY})`}
            role={!isEyeFixed ? 'button' : undefined}
            tabIndex={!isEyeFixed ? 0 : undefined}
            aria-label={
              !isEyeFixed
                ? 'Setup flaw: eye position is above the vertical ruler mark causing parallax error. Activate to align at eye level.'
                : 'Read vertical ruler at eye level'
            }
            onClick={!isEyeFixed ? () => setupAudit?.onFixEye?.() : undefined}
            onKeyDown={
              !isEyeFixed
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setupAudit?.onFixEye?.();
                    }
                  }
                : undefined
            }
            className={!isEyeFixed ? 'cursor-pointer focus:outline-none' : undefined}
          >
            {!isEyeFixed && (
              <rect
                x={-16}
                y={-22}
                width={158}
                height={36}
                rx="6"
                fill="rgba(255,107,53,0.12)"
                stroke="#FF6B35"
                strokeWidth="1.4"
                strokeDasharray="4 2"
              />
            )}
            <line
              x1={10}
              y1={0}
              x2={verticalRulerX - Math.max(26, verticalRulerX - 74) - 8}
              y2={rulerTopY - rulerEyeY}
              stroke={eyeAccent}
              strokeWidth={isEyeFixed ? 1.3 : 1.7}
              strokeDasharray="3 2"
            />
            <ellipse
              cx="0"
              cy="0"
              rx="8.5"
              ry="4.2"
              fill="#0D0D0D"
              stroke={eyeAccent}
              strokeWidth={isEyeFixed ? 1.2 : 1.6}
            />
            <circle cx="0" cy="0" r="2" fill={eyeAccent} />
            <text
              x={-10}
              y={-9}
              textAnchor="start"
              fill={isEyeFixed ? '#C4B5FD' : '#FF6B35'}
              fontSize="8.5"
              fontWeight={isEyeFixed ? '500' : '700'}
              fontFamily="JetBrains Mono, monospace"
            >
              {!isEyeFixed ? 'TAP TO FIX: RULER PARALLAX' : 'Eye-level ruler reading ✓'}
            </text>
          </g>
        )}

        {/* Stackable Wooden Support Blocks */}
        <g aria-label="Stacked support blocks">
          {Array.from({ length: blockCount }).map((_, idx) => {
            const by = BENCH_Y - (idx + 1) * singleBlockH;
            return (
              <rect
                key={idx}
                x={supportX - 23}
                y={by + 1}
                width={46}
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
          x="18"
          y={BENCH_Y + 26}
          fill="#9CA3AF"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
          letterSpacing="0.06em"
        >
          VARIANT A: 2D SVG LAB BENCH · 90° SET SQUARE TO BENCH
        </text>
        <text
          x={SVG_W - 18}
          y={BENCH_Y + 26}
          textAnchor="end"
          fill="#9CA3AF"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          SLOPE {angleDeg.toFixed(1)}° · RUNWAY {rampLengthM.toFixed(2)} m
        </text>

        {/* Rotated Ramp Runway Frame (bottom edge at y = 0 rests cleanly on BENCH_Y) */}
        <g transform={`translate(${topX}, ${topY}) rotate(${angleDeg})`}>
          {/* Runway deck + integrated calibrated slope metre ruler on front face */}
          <rect
            x={0}
            y={DECK_Y}
            width={rampPx}
            height={PLANK_H}
            rx="2"
            fill="#0D1117"
            stroke="#00D4AA"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
          <rect x={1} y={DECK_Y} width={rampPx - 2} height={4.5} fill="#25313E" />

          {/* Calibrated Slope Metre Ruler ticks embedded along front edge */}
          <g aria-label="Calibrated slope metre ruler">
            {rulerTicks.map((tk) => (
              <g key={tk.cm}>
                <line
                  x1={tk.x}
                  y1={DECK_Y + 4.5}
                  x2={tk.x}
                  y2={DECK_Y + (tk.isMajor ? 10.5 : 8)}
                  stroke={tk.isMajor ? '#E5E7EB' : '#6B7280'}
                  strokeWidth={tk.isMajor ? 1.05 : 0.75}
                />
                {tk.isMajor && tk.cm <= 100 && (
                  <text
                    x={tk.x + 2}
                    y={-2}
                    fill="#9CA3AF"
                    fontSize="7.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {(tk.cm / 100).toFixed(1)}m
                  </text>
                )}
              </g>
            ))}
          </g>

          {/* Top release stop & bottom end cushion */}
          <rect
            x={-4}
            y={DECK_Y - 14}
            width={6}
            height={PLANK_H + 14}
            rx="1.5"
            fill="#2A2F3A"
            stroke="#6B7280"
          />
          <rect
            x={rampPx - 8}
            y={DECK_Y - 16}
            width={9}
            height={PLANK_H + 16}
            rx="2"
            fill="#2B1818"
            stroke="#FF6B35"
            strokeWidth="1.2"
          />

          {/* Start & Finish Deck Marks */}
          <line
            x1={startX}
            y1={isLightGates ? DECK_Y : DECK_Y - 56}
            x2={startX}
            y2={0}
            stroke="#00D4AA"
            strokeWidth={isLightGates ? 2 : 1.4}
            strokeDasharray={isLightGates ? 'none' : '4 3'}
          />
          <line
            x1={finishX}
            y1={isLightGates ? DECK_Y : DECK_Y - 56}
            x2={finishX}
            y2={0}
            stroke="#FF6B35"
            strokeWidth={isLightGates ? 2 : 1.4}
            strokeDasharray={isLightGates ? 'none' : '4 3'}
          />

          {/* PAINT LAYER 1: Back post of each open U-frame light gate (behind car + card) */}
          {isLightGates && (
            <g aria-label="Light gate rear arch posts">
              {lightGates.map((g) => (
                <g key={`${g.id}-back`} transform={`translate(${g.x}, 0)`}>
                  <rect
                    x={-5.5}
                    y={archCeilingY}
                    width={11}
                    height={DECK_Y - archCeilingY}
                    rx="1.5"
                    fill="#11161F"
                    stroke="#2E3747"
                    strokeWidth="1"
                  />
                  <rect
                    x={-2}
                    y={archCeilingY + 4}
                    width={4}
                    height={DECK_Y - archCeilingY - 8}
                    fill="#080B10"
                  />
                  {/* Rear infrared emitter lens */}
                  <circle
                    cx={0}
                    cy={beamY}
                    r={3.2}
                    fill={g.broken ? '#FF6B35' : '#00D4AA'}
                    fillOpacity="0.9"
                  />
                </g>
              ))}
            </g>
          )}

          {/* PAINT LAYER 2: Toy car + 0.10 m interrupt card strip passing through the open gate */}
          <g aria-label="Toy car on ramp">
            {isLightGates && (
              <g>
                <rect
                  x={carFrontX - cardLenPx}
                  y={cardTopY}
                  width={cardLenPx}
                  height={cardHeight}
                  rx="1.5"
                  fill="#F5F5F5"
                  stroke="#00D4AA"
                  strokeWidth="1.5"
                />
                <text
                  x={carFrontX - cardLenPx / 2}
                  y={beamY + 2.8}
                  textAnchor="middle"
                  fill="#0A0F14"
                  fontSize="7.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {cardLengthM.toFixed(2)}m
                </text>
              </g>
            )}
            <path
              d={[
                `M ${carRearX + 2} ${DECK_Y - wheelR}`,
                `L ${carFrontX - 2} ${DECK_Y - wheelR}`,
                `L ${carFrontX} ${DECK_Y - wheelR - 9}`,
                `L ${carRearX + carLenPx * 0.68} ${DECK_Y - wheelR - 19}`,
                `L ${carRearX + carLenPx * 0.24} ${DECK_Y - wheelR - 19}`,
                `L ${carRearX + 2} ${DECK_Y - wheelR - 9}`,
                'Z',
              ].join(' ')}
              fill="#112826"
              stroke="#00D4AA"
              strokeWidth="1.7"
            />
            <path
              d={`M ${carRearX + carLenPx * 0.28} ${DECK_Y - wheelR - 16} L ${carRearX + carLenPx * 0.64} ${DECK_Y - wheelR - 16} L ${carRearX + carLenPx * 0.74} ${DECK_Y - wheelR - 9} L ${carRearX + carLenPx * 0.18} ${DECK_Y - wheelR - 9} Z`}
              fill="#00D4AA"
              fillOpacity="0.22"
            />
            {/* Front alignment dot */}
            <circle cx={carFrontX} cy={DECK_Y - wheelR - 4} r="2.8" fill="#00D4AA" />
            {[carRearX + 15, carFrontX - 14].map((wx, idx) => (
              <g key={idx} transform={`translate(${wx}, ${DECK_Y - wheelR}) rotate(${wheelDeg})`}>
                <circle r={wheelR} fill="#09090B" stroke="#E5E7EB" strokeWidth="1.5" />
                <line x1={-wheelR + 2} y1={0} x2={wheelR - 2} y2={0} stroke="#00D4AA" strokeWidth="1.25" />
                <circle r="1.7" fill="#F5F5F5" />
              </g>
            ))}
          </g>

          {/* PAINT LAYER 3: Optical beam at card height (#00D4AA clear, #FF6B35 interrupted) */}
          {isLightGates && (
            <g aria-label="Light gate optical beams">
              {lightGates.map((g) => {
                const beamColor = g.broken ? '#FF6B35' : '#00D4AA';
                return (
                  <g key={`${g.id}-beam`} transform={`translate(${g.x}, 0)`}>
                    <line
                      x1={-8}
                      y1={beamY}
                      x2={8}
                      y2={beamY}
                      stroke={beamColor}
                      strokeWidth={g.broken ? 2.4 : 1.8}
                      strokeOpacity={g.broken ? 0.95 : 0.75}
                      strokeDasharray={g.broken ? 'none' : '3 2'}
                    />
                    <circle
                      cx={0}
                      cy={beamY}
                      r={g.broken ? 3.8 : 2.5}
                      fill={beamColor}
                      fillOpacity={g.broken ? 0.95 : 0.8}
                    />
                    {g.broken && (
                      <circle
                        cx={0}
                        cy={beamY}
                        r={6.5}
                        fill="none"
                        stroke="#FF6B35"
                        strokeWidth="1.1"
                        strokeOpacity="0.85"
                      />
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* PAINT LAYER 4: Translucent front sensor cap + overhead U-frame bridge */}
          {isLightGates && (
            <g aria-label="Light gate front sensor caps">
              {lightGates.map((g) => {
                const capColor = g.broken ? '#FF6B35' : '#00D4AA';
                return (
                  <g key={`${g.id}-front`} transform={`translate(${g.x}, 0)`}>
                    {/* Overhead horizontal gantry bridge cleanly above the 0.10 m card */}
                    <rect
                      x={-13}
                      y={archTopY}
                      width={26}
                      height={9}
                      rx="2.5"
                      fill="#161C26"
                      fillOpacity="0.9"
                      stroke={capColor}
                      strokeWidth="1.35"
                    />
                    {/* Translucent front arch shoulders framing the open portal */}
                    <rect
                      x={-11}
                      y={archCeilingY}
                      width={3}
                      height={8}
                      rx="1"
                      fill="#1F2735"
                      fillOpacity="0.65"
                      stroke={capColor}
                      strokeOpacity="0.6"
                      strokeWidth="0.9"
                    />
                    <rect
                      x={8}
                      y={archCeilingY}
                      width={3}
                      height={8}
                      rx="1"
                      fill="#1F2735"
                      fillOpacity="0.65"
                      stroke={capColor}
                      strokeOpacity="0.6"
                      strokeWidth="0.9"
                    />
                    {/* Translucent front base clamp gripping runway */}
                    <rect
                      x={-9}
                      y={DECK_Y - 5}
                      width={18}
                      height={7}
                      rx="1.5"
                      fill="#161C26"
                      fillOpacity="0.72"
                      stroke={capColor}
                      strokeOpacity="0.85"
                      strokeWidth="1.1"
                    />
                    {/* Active overhead status LED */}
                    <circle
                      cx={0}
                      cy={archTopY + 4.5}
                      r={g.broken ? 3.2 : 2.3}
                      fill={capColor}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* Start & Finish AO3 Pills + Distance s Span Bracket (stacked cleanly above arches) */}
          <g>
            {/* Start / Gate 1 badge */}
            <rect
              x={startX - 27}
              y={DECK_Y - 84}
              width={54}
              height={15}
              rx="3"
              fill="#0D0D0D"
              stroke="#00D4AA"
            />
            <text
              x={startX}
              y={DECK_Y - 73.5}
              textAnchor="middle"
              fill="#00D4AA"
              fontSize="8.8"
              fontFamily="JetBrains Mono, monospace"
            >
              {isLightGates ? 'GATE 1' : 'START'}
            </text>

            {/* Finish / Gate 2 badge */}
            <rect
              x={finishX - 27}
              y={DECK_Y - 84}
              width={54}
              height={15}
              rx="3"
              fill="#0D0D0D"
              stroke="#FF6B35"
            />
            <text
              x={finishX}
              y={DECK_Y - 73.5}
              textAnchor="middle"
              fill="#FF6B35"
              fontSize="8.8"
              fontFamily="JetBrains Mono, monospace"
            >
              {isLightGates ? 'GATE 2' : 'FINISH'}
            </text>

            {/* Distance s span bracket centered cleanly between Start & Finish badges */}
            <line
              x1={startX + 29}
              y1={DECK_Y - 76.5}
              x2={finishX - 29}
              y2={DECK_Y - 76.5}
              stroke="#00D4AA"
              strokeWidth="1.4"
            />
            <rect
              x={(startX + finishX) / 2 - 48}
              y={DECK_Y - 85}
              width={96}
              height={17}
              rx="3"
              fill="#050505"
              stroke="#00D4AA"
              strokeOpacity="0.55"
            />
            <text
              x={(startX + finishX) / 2}
              y={DECK_Y - 73.5}
              textAnchor="middle"
              fill="#F5F5F5"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              Distance s = {trackDistanceM.toFixed(2)}m
            </text>
          </g>

          {/* Eye-level parallax sightline moved off runway finish mark onto vertical metre ruler */}
        </g>

        {/* Live Instrument Readout Box (Stopwatch vs Light Gate Data Logger) */}
        <g transform={`translate(${SVG_W - 242}, 12)`}>
          <rect
            x="0"
            y="0"
            width="230"
            height={isLightGates ? 80 : 66}
            rx="6"
            fill="#0D0D0D"
            fillOpacity="0.94"
            stroke={isLightGates ? '#00D4AA' : '#1F1F1F'}
            strokeOpacity={isLightGates ? 0.45 : 1}
          />
          <text
            x="12"
            y="17"
            fill="#9CA3AF"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="0.06em"
          >
            {isLightGates ? 'LIGHT GATE DATA LOGGER' : 'HANDHELD STOPWATCH'}
          </text>
          <text
            x="12"
            y="37"
            fill="#00D4AA"
            fontSize="14"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
          >
            t = {(currentMotion?.t ?? 0).toFixed(isLightGates ? 3 : 2)} s
          </text>
          <text
            x="126"
            y="37"
            fill="#F5F5F5"
            fontSize="13"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
          >
            v = {(currentMotion?.v ?? 0).toFixed(2)} m/s
          </text>
          <text
            x="12"
            y="55"
            fill="#9CA3AF"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            s = {(currentMotion?.s ?? 0).toFixed(2)} m · card {cardLengthM.toFixed(2)} m
          </text>
          {isLightGates && (
            <text
              x="12"
              y="71"
              fill="#FF6B35"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              Gate pass: {idealRun ? roundTo(idealRun.gatePassageTimeS, 3).toFixed(3) : '0.000'} s
            </text>
          )}
        </g>
      </svg>
    </div>
  );
}
