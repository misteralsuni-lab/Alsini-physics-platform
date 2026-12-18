import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Activity,
} from 'lucide-react';
import Button from './Button';
import {
  CHAPTER1_GRAPH_PRESETS,
  evaluatePiecewise,
  evaluatePiecewiseGradient,
  integratePiecewiseVT,
  sampleDTFromVT,
  computeVTAreaDecomposition,
  roundTo,
} from '../lib/kinematicsMath';

const SVG_W = 520;
const SVG_H = 224;
const PAD = { left: 46, right: 20, top: 18, bottom: 32 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

function HeroKinematicsScope({ isOpenPreview = false }) {
  const preset = CHAPTER1_GRAPH_PRESETS[3];
  const [traceMode, setTraceMode] = useState('vt');
  const [currentTime, setCurrentTime] = useState(6.0);
  const [isPlaying, setIsPlaying] = useState(false);

  const rafRef = useRef(null);
  const lastTsRef = useRef(null);

  // Respect prefers-reduced-motion: never auto-play on load; under reduced motion
  // step in calm discrete 1 s increments instead of continuous rAF motion (WCAG 2.2.2).
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
      return undefined;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const intervalId = window.setInterval(() => {
        setCurrentTime((prev) => {
          const next = Math.min(preset.tMax, Math.floor(prev) + 1);
          if (next >= preset.tMax) {
            setIsPlaying(false);
            return preset.tMax;
          }
          return next;
        });
      }, 900);
      return () => window.clearInterval(intervalId);
    }

    const tick = (ts) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dt = (ts - lastTsRef.current) / 1000;
      lastTsRef.current = ts;
      setCurrentTime((prev) => {
        const next = prev + dt * 1.4;
        if (next >= preset.tMax) {
          setIsPlaying(false);
          return preset.tMax;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, preset.tMax]);

  const dtSeries = useMemo(
    () => sampleDTFromVT(preset.vtPoints, 48, 0),
    [preset.vtPoints]
  );

  const activePoints = traceMode === 'vt' ? preset.vtPoints : dtSeries;
  const yMax = traceMode === 'vt' ? preset.vMax : preset.dMax;
  const yLabel = traceMode === 'vt' ? 'v (m/s)' : 'd (m)';

  const xOf = (t) => PAD.left + (Math.min(preset.tMax, Math.max(0, t)) / preset.tMax) * PLOT_W;
  const yOf = (y) => PAD.top + PLOT_H - (Math.min(yMax, Math.max(0, y)) / yMax) * PLOT_H;

  const polylinePoints = activePoints
    .map((pt) => `${xOf(pt.t).toFixed(1)},${yOf(pt.y).toFixed(1)}`)
    .join(' ');

  // Area polygon under v-t curve from 0 to currentTime
  const areaPolygonPoints = useMemo(() => {
    if (traceMode !== 'vt' || currentTime <= 0.05) return '';
    const mapX = (t) => PAD.left + (Math.min(preset.tMax, Math.max(0, t)) / preset.tMax) * PLOT_W;
    const mapY = (y) => PAD.top + PLOT_H - (Math.min(preset.vMax, Math.max(0, y)) / preset.vMax) * PLOT_H;
    const pts = [`${mapX(0).toFixed(1)},${mapY(0).toFixed(1)}`];
    for (const vertex of preset.vtPoints) {
      if (vertex.t <= currentTime) {
        pts.push(`${mapX(vertex.t).toFixed(1)},${mapY(vertex.y).toFixed(1)}`);
      }
    }
    const vNow = evaluatePiecewise(preset.vtPoints, currentTime);
    pts.push(`${mapX(currentTime).toFixed(1)},${mapY(vNow).toFixed(1)}`);
    pts.push(`${mapX(currentTime).toFixed(1)},${mapY(0).toFixed(1)}`);
    return pts.join(' ');
  }, [traceMode, currentTime, preset.vtPoints, preset.tMax, preset.vMax]);

  const liveVelocity = roundTo(evaluatePiecewise(preset.vtPoints, currentTime), 1);
  const liveDistance = roundTo(integratePiecewiseVT(preset.vtPoints, currentTime, 0), 1);
  const liveGradient = roundTo(evaluatePiecewiseGradient(activePoints, currentTime), 2);
  const areaDecomposition = useMemo(
    () => computeVTAreaDecomposition(preset.vtPoints, 0, Math.max(0.1, currentTime)),
    [preset.vtPoints, currentTime]
  );

  const probeY = traceMode === 'vt' ? liveVelocity : liveDistance;
  const probeCx = xOf(currentTime);
  const probeCy = yOf(probeY);

  // Caliper highlight on acceleration ramp (0 s -> 4 s)
  const calT1 = 0;
  const calT2 = 4;
  const calY1 = evaluatePiecewise(activePoints, calT1);
  const calY2 = evaluatePiecewise(activePoints, calT2);

  const xTicks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count + 1 }, (_, i) =>
      roundTo((preset.tMax / count) * i, 1)
    );
  }, [preset.tMax]);

  const yTicks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count + 1 }, (_, i) =>
      roundTo((yMax / count) * i, 1)
    );
  }, [yMax]);

  const handleTogglePlay = () => {
    if (!isPlaying && currentTime >= preset.tMax - 0.05) {
      setCurrentTime(0);
    }
    setIsPlaying((prev) => !prev);
  };

  return (
    <div className="eduvle-scope-widget bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden">
      {/* Instrument Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#0A0A0A] border-b border-[#1F1F1F]">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#00D4AA]" aria-hidden="true" />
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#F5F5F5]">
            Ch.1 Live Kinematics Scope
          </span>
        </div>

        <div
          className="inline-flex items-center rounded-md bg-[#050505] border border-[#1F1F1F] p-0.5"
          role="group"
          aria-label="Graph trace mode"
        >
          <button
            type="button"
            aria-pressed={traceMode === 'vt'}
            onClick={() => setTraceMode('vt')}
            className={`min-h-[30px] px-2.5 py-1 rounded font-mono text-[11px] transition-colors ${
              traceMode === 'vt'
                ? 'bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/40'
                : 'text-[#9CA3AF] hover:text-[#F5F5F5] border border-transparent'
            }`}
          >
            v-t Graph
          </button>
          <button
            type="button"
            aria-pressed={traceMode === 'dt'}
            onClick={() => setTraceMode('dt')}
            className={`min-h-[30px] px-2.5 py-1 rounded font-mono text-[11px] transition-colors ${
              traceMode === 'dt'
                ? 'bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/40'
                : 'text-[#9CA3AF] hover:text-[#F5F5F5] border border-transparent'
            }`}
          >
            d-t Graph
          </button>
        </div>
      </div>

      {/* Oscilloscope Plot Canvas */}
      <div className="p-4 space-y-4">
        <div className="relative bg-[#050505] border border-[#1F1F1F] rounded-md p-2 overflow-hidden">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            role="img"
            aria-labelledby="hero-scope-title hero-scope-desc"
            className="w-full h-auto block"
          >
            <title id="hero-scope-title">
              Interactive Chapter 1 {traceMode === 'vt' ? 'Velocity-Time' : 'Distance-Time'} Graph
            </title>
            <desc id="hero-scope-desc">
              Live physics trace from 0 to 10 seconds showing constant acceleration from 0 to 4 seconds, constant velocity from 4 to 8 seconds, and deceleration from 8 to 10 seconds. Current probe at {roundTo(currentTime, 1)} seconds.
            </desc>

            {/* Horizontal & Vertical Gridlines */}
            {yTicks.map((val) => {
              const py = yOf(val);
              return (
                <g key={`y-${val}`}>
                  <line
                    x1={PAD.left}
                    y1={py}
                    x2={SVG_W - PAD.right}
                    y2={py}
                    stroke="#1F1F1F"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD.left - 8}
                    y={py + 3.5}
                    textAnchor="end"
                    fill="#9CA3AF"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {xTicks.map((t) => {
              const px = xOf(t);
              return (
                <g key={`x-${t}`}>
                  <line
                    x1={px}
                    y1={PAD.top}
                    x2={px}
                    y2={PAD.top + PLOT_H}
                    stroke="#1F1F1F"
                    strokeWidth="1"
                  />
                  <text
                    x={px}
                    y={SVG_H - 10}
                    textAnchor="middle"
                    fill="#9CA3AF"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t}s
                  </text>
                </g>
              );
            })}

            {/* Axes */}
            <line
              x1={PAD.left}
              y1={PAD.top}
              x2={PAD.left}
              y2={PAD.top + PLOT_H}
              stroke="#6B7280"
              strokeWidth="1.2"
            />
            <line
              x1={PAD.left}
              y1={PAD.top + PLOT_H}
              x2={SVG_W - PAD.right}
              y2={PAD.top + PLOT_H}
              stroke="#6B7280"
              strokeWidth="1.2"
            />

            {/* Axis Labels */}
            <text
              x={PAD.left + 6}
              y={PAD.top + 10}
              fill="#9CA3AF"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {yLabel}
            </text>

            {/* Shaded Distance Area under v-t Trace */}
            {traceMode === 'vt' && areaPolygonPoints && (
              <polygon
                points={areaPolygonPoints}
                fill="#00D4AA"
                fillOpacity="0.14"
              />
            )}

            {/* Orange Gradient Caliper Reference Triangle (0s -> 4s) */}
            <polyline
              points={`${xOf(calT1)},${yOf(calY1)} ${xOf(calT2)},${yOf(calY1)} ${xOf(calT2)},${yOf(calY2)}`}
              fill="none"
              stroke="#FF6B35"
              strokeWidth="1.25"
              strokeDasharray="4 3"
              strokeOpacity="0.75"
            />

            {/* Main Physics Trace */}
            <polyline
              points={polylinePoints}
              fill="none"
              stroke="#00D4AA"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Vertical Probe Cursor */}
            <line
              x1={probeCx}
              y1={PAD.top}
              x2={probeCx}
              y2={PAD.top + PLOT_H}
              stroke="#FF6B35"
              strokeWidth="1.25"
              strokeDasharray="3 3"
            />
            <circle
              cx={probeCx}
              cy={probeCy}
              r="5.5"
              fill="#050505"
              stroke="#FF6B35"
              strokeWidth="2.25"
            />
          </svg>
        </div>

        {/* Scrubber + Playback Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md bg-[#141414] border border-[#1F1F1F] hover:border-[#00D4AA]/45 text-[#F5F5F5] text-xs font-mono transition-colors"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 text-[#FF6B35]" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            aria-label="Reset time to 0 seconds"
            className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-md bg-[#0A0A0A] border border-[#1F1F1F] hover:border-[#00D4AA]/45 text-[#9CA3AF] hover:text-[#F5F5F5] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <div className="flex-1 min-w-[160px] flex items-center gap-2.5">
            <label
              htmlFor="hero-time-slider"
              className="font-mono text-[11px] text-[#9CA3AF] shrink-0"
            >
              t = {roundTo(currentTime, 1).toFixed(1)}s
            </label>
            <input
              id="hero-time-slider"
              type="range"
              min="0"
              max={preset.tMax}
              step="0.1"
              value={currentTime}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentTime(Number(e.target.value));
              }}
              className="w-full cursor-pointer accent-[#00D4AA]"
            />
          </div>
        </div>

        {/* Live Telemetry Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-[#050505] border border-[#1F1F1F] rounded-md px-3 py-2">
            <div className="font-mono text-[10px] uppercase tracking-[0.07em] text-[#9CA3AF]">
              Velocity v
            </div>
            <div className="font-mono tabular-nums text-sm font-medium text-[#00D4AA] mt-0.5">
              {liveVelocity.toFixed(1)} m/s
            </div>
          </div>

          <div className="bg-[#050505] border border-[#1F1F1F] rounded-md px-3 py-2">
            <div className="font-mono text-[10px] uppercase tracking-[0.07em] text-[#9CA3AF]">
              {traceMode === 'vt' ? 'Gradient a' : 'Gradient v'}
            </div>
            <div className="font-mono tabular-nums text-sm font-medium text-[#FF6B35] mt-0.5">
              {liveGradient.toFixed(1)} {traceMode === 'vt' ? 'm/s²' : 'm/s'}
            </div>
          </div>

          <div className="bg-[#050505] border border-[#1F1F1F] rounded-md px-3 py-2">
            <div className="font-mono text-[10px] uppercase tracking-[0.07em] text-[#9CA3AF]">
              Area s
            </div>
            <div className="font-mono tabular-nums text-sm font-medium text-[#F5F5F5] mt-0.5">
              {roundTo(areaDecomposition.totalDistance ?? liveDistance, 1).toFixed(1)} m
            </div>
          </div>
        </div>

        {/* Live Tutor Handoff Hint */}
        <div className="pt-2 border-t border-[#1F1F1F] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#9CA3AF]">
            <Sparkles className="w-3.5 h-3.5 text-[#00D4AA]" aria-hidden="true" />
            <span>Inside the studio, this graph connects directly to your AI Physics Tutor.</span>
          </span>
          <Link
            to={isOpenPreview ? '/dashboard' : '/auth'}
            className="font-mono text-[#00D4AA] hover:underline inline-flex items-center gap-1"
          >
            <span>Launch Studio</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function Hero({ isOpenPreview = false }) {
  return (
    <section className="relative w-full bg-[#050505] border-b border-[#1F1F1F] overflow-hidden">
      {/* Subtle 2px top scan-line accent per DESIGN.md Title Card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#00D4AA]/50"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-30"
      >
        <div className="eduvle-scan-sweep w-full h-[2px] bg-[#00D4AA]/35" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-16 sm:pb-24 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Mission-Control Editorial Copy */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#0D0D0D] border border-[#1F1F1F]">
              <span
                className="w-2 h-2 rounded-full bg-[#00D4AA]"
                aria-hidden="true"
              />
              <span className="font-mono text-xs uppercase tracking-[0.08em] text-[#F5F5F5]">
                Edexcel IGCSE Physics · Chapter 1 Live
              </span>
            </div>

            <h1
              id="main-content"
              tabIndex={-1}
              className="font-display font-bold text-[#F5F5F5] tracking-[-0.025em] leading-[1.08] text-balance focus:outline-none"
              style={{ fontSize: 'clamp(2.25rem, 1.4rem + 2.8vw, 4rem)' }}
            >
              Physics mastery built like a{' '}
              <span className="text-[#00D4AA]">precision lab</span>, not a slide deck.
            </h1>

            <p className="text-[#9CA3AF] text-base sm:text-lg leading-relaxed max-w-[58ch] text-pretty">
              <strong className="text-[#F5F5F5] font-semibold">EDUVLE</strong> is a calm, open-access virtual learning studio for Edexcel IGCSE Physics. Manipulate live motion graphs, step through Guided Practice examples, inspect original past-paper worksheets, and learn with an AI Physics Tutor grounded in Edexcel mark schemes and examiner reports.
            </p>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button to={isOpenPreview ? '/dashboard' : '/auth'} variant="primary">
                <span>Open Chapter 1 Studio</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
              <Button href="#chapter-1" variant="secondary">
                <span>Explore Chapter 1</span>
              </Button>
            </div>

            {/* Grounded Live Chapter 1 Highlights */}
            <dl className="grid grid-cols-3 gap-3 pt-4 border-t border-[#1F1F1F] max-w-xl">
              <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-3">
                <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#9CA3AF]">
                  Chapter 1
                </dt>
                <dd className="font-display font-bold text-xl sm:text-2xl text-[#00D4AA] mt-0.5 tabular-nums">
                  4 Blocks
                </dd>
              </div>
              <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-3">
                <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#9CA3AF]">
                  Motion Graphs
                </dt>
                <dd className="font-display font-bold text-xl sm:text-2xl text-[#F5F5F5] mt-0.5">
                  d-t &amp; v-t
                </dd>
              </div>
              <div className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-md p-3">
                <dt className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#9CA3AF]">
                  AI Tutor
                </dt>
                <dd className="font-display font-bold text-xl sm:text-2xl text-[#FF6B35] mt-0.5">
                  Edexcel-Led
                </dd>
              </div>
            </dl>
          </div>

          {/* Right Column: Live Interactive Chapter 1 Kinematics Scope */}
          <div className="lg:col-span-6">
            <HeroKinematicsScope isOpenPreview={isOpenPreview} />
          </div>
        </div>
      </div>
    </section>
  );
}
