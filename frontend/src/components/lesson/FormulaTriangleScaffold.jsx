import React, { useState } from 'react';
import { Triangle } from 'lucide-react';
import ScannableMarkdown from './ScannableMarkdown';

const TRIANGLE_CONFIGS = {
  speed: {
    code: 'EQ-CH1-01',
    title: 'Average Speed Formula Triangle',
    subtitle: 'Tap any quantity to cover it and see the exact rearrangement.',
    top: { key: 's', symbol: 's', name: 'Distance moved (m)' },
    bottomLeft: { key: 'v', symbol: 'v', name: 'Average speed (m/s)' },
    bottomRight: { key: 't', symbol: 't', name: 'Time taken (s)' },
    rearrangements: {
      v: {
        label: 'Find average speed',
        latex: '$$v = \\dfrac{s}{t}$$',
        tip: 'Cover v → distance s sits over time t, so divide s by t.',
      },
      s: {
        label: 'Find distance moved',
        latex: '$$s = v \\times t$$',
        tip: 'Cover s → v and t sit side by side, so multiply v by t.',
      },
      t: {
        label: 'Find time taken',
        latex: '$$t = \\dfrac{s}{v}$$',
        tip: 'Cover t → distance s sits over speed v, so divide s by v.',
      },
    },
  },
  acceleration: {
    code: 'EQ-CH1-02',
    title: 'Acceleration Formula Triangle',
    subtitle: 'Tap any quantity to cover it and see how to rearrange.',
    top: { key: 'dv', symbol: 'v − u', name: 'Change in velocity (m/s)' },
    bottomLeft: { key: 'a', symbol: 'a', name: 'Acceleration (m/s²)' },
    bottomRight: { key: 't', symbol: 't', name: 'Time taken (s)' },
    rearrangements: {
      a: {
        label: 'Find acceleration',
        latex: '$$a = \\dfrac{v - u}{t}$$',
        tip: 'Cover a → change in velocity (v − u) sits over time t.',
      },
      dv: {
        label: 'Find change in velocity',
        latex: '$$v - u = a \\times t$$',
        tip: 'Cover (v − u) → multiply acceleration a by time t, then add u if solving for v.',
      },
      t: {
        label: 'Find time taken',
        latex: '$$t = \\dfrac{v - u}{a}$$',
        tip: 'Cover t → change in velocity (v − u) sits over acceleration a.',
      },
    },
  },
};

export default function FormulaTriangleScaffold({
  variant = 'speed',
  defaultOpen = false,
  isTeacherMode = false,
}) {
  const config = TRIANGLE_CONFIGS[variant] || TRIANGLE_CONFIGS.speed;
  const [coveredKey, setCoveredKey] = useState(config.bottomLeft.key);

  const activeRearrangement =
    config.rearrangements[coveredKey] || config.rearrangements[config.bottomLeft.key];

  return (
    <details
      open={defaultOpen || undefined}
      className="studio-disclosure bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
    >
      <summary className="px-4 py-2.5 bg-[#0A0A0A] hover:bg-[#141414] text-[#F5F5F5] transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00D4AA]/60">
        <Triangle className="w-3.5 h-3.5 text-[#6C5CE7] shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <span className="font-studio-display text-[13px] font-medium text-[#F5F5F5]">
          Optional Scaffold: {config.title}
        </span>
        {isTeacherMode && config.code && (
          <span className="ml-auto font-studio-mono text-[10.5px] text-[#00D4AA] bg-[#00D4AA]/[0.08] border border-[#00D4AA]/20 px-1.5 py-0.5 rounded">
            [{config.code}]
          </span>
        )}
      </summary>

      <div className="p-4 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        {/* Interactive SVG Triangle */}
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 220 175"
            role="group"
            aria-label={config.title}
            className="w-[210px] h-auto select-none"
          >
            <polygon
              points="110,12 204,162 16,162"
              fill="var(--calm-ground, #050505)"
              stroke="var(--calm-hairline-strong, #1F1F1F)"
              strokeWidth="2"
            />
            {/* Horizontal division bar */}
            <line x1="62" y1="92" x2="158" y2="92" stroke="var(--calm-cta, #00D4AA)" strokeOpacity="0.55" strokeWidth="1.5" />
            {/* Vertical multiply divider */}
            <line x1="110" y1="92" x2="110" y2="162" stroke="var(--calm-plot-axis, rgba(255,255,255,0.16))" strokeWidth="1.5" />

            {/* Top slot */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Solve for ${config.top.name}`}
              aria-pressed={coveredKey === config.top.key}
              onClick={() => setCoveredKey(config.top.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCoveredKey(config.top.key);
                }
              }}
              className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00D4AA]"
            >
              <circle
                cx="110"
                cy="62"
                r="22"
                fill={coveredKey === config.top.key ? 'var(--calm-cta-soft, #00D4AA22)' : 'var(--calm-elevated, #141414)'}
                stroke={coveredKey === config.top.key ? 'var(--calm-cta, #00D4AA)' : 'var(--calm-hairline-strong, rgba(255,255,255,0.12))'}
                strokeWidth="1.5"
              />
              <text
                x="110"
                y="67"
                textAnchor="middle"
                fill={coveredKey === config.top.key ? 'var(--calm-cta, #00D4AA)' : 'var(--calm-heading, #F5F5F5)'}
                fontSize={config.top.symbol.length > 2 ? '13' : '17'}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {config.top.symbol}
              </text>
            </g>

            {/* Bottom Left slot */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Solve for ${config.bottomLeft.name}`}
              aria-pressed={coveredKey === config.bottomLeft.key}
              onClick={() => setCoveredKey(config.bottomLeft.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCoveredKey(config.bottomLeft.key);
                }
              }}
              className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00D4AA]"
            >
              <circle
                cx="72"
                cy="130"
                r="22"
                fill={coveredKey === config.bottomLeft.key ? 'var(--calm-cta-soft, #00D4AA22)' : 'var(--calm-elevated, #141414)'}
                stroke={coveredKey === config.bottomLeft.key ? 'var(--calm-cta, #00D4AA)' : 'var(--calm-hairline-strong, rgba(255,255,255,0.12))'}
                strokeWidth="1.5"
              />
              <text
                x="72"
                y="135"
                textAnchor="middle"
                fill={coveredKey === config.bottomLeft.key ? 'var(--calm-cta, #00D4AA)' : 'var(--calm-heading, #F5F5F5)'}
                fontSize="17"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {config.bottomLeft.symbol}
              </text>
            </g>

            {/* Bottom Right slot */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Solve for ${config.bottomRight.name}`}
              aria-pressed={coveredKey === config.bottomRight.key}
              onClick={() => setCoveredKey(config.bottomRight.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCoveredKey(config.bottomRight.key);
                }
              }}
              className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00D4AA]"
            >
              <circle
                cx="148"
                cy="130"
                r="22"
                fill={coveredKey === config.bottomRight.key ? 'var(--calm-cta-soft, #00D4AA22)' : 'var(--calm-elevated, #141414)'}
                stroke={coveredKey === config.bottomRight.key ? 'var(--calm-cta, #00D4AA)' : 'var(--calm-hairline-strong, rgba(255,255,255,0.12))'}
                strokeWidth="1.5"
              />
              <text
                x="148"
                y="135"
                textAnchor="middle"
                fill={coveredKey === config.bottomRight.key ? 'var(--calm-cta, #00D4AA)' : 'var(--calm-heading, #F5F5F5)'}
                fontSize="17"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {config.bottomRight.symbol}
              </text>
            </g>
          </svg>
          <p className="text-[0.8125rem] text-[#9CA3AF] mt-1.5 text-center">{config.subtitle}</p>
        </div>

        {/* Rearranged stacked KaTeX equation */}
        <div className="p-4 rounded-md bg-[#050505] border border-white/[0.09] space-y-2">
          <div className="font-studio-mono text-[0.75rem] uppercase tracking-wider font-semibold text-[#00D4AA]">
            {activeRearrangement.label}
          </div>
          <div className="text-[#FFFFFF] text-lg py-1">
            <ScannableMarkdown variant="lesson">{activeRearrangement.latex}</ScannableMarkdown>
          </div>
          <p className="text-[0.875rem] text-[#C8CDD5] leading-relaxed">
            {activeRearrangement.tip}
          </p>
        </div>
      </div>
    </details>
  );
}
